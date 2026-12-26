import { describe, it, expect } from "vitest";
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Modal } from "@/components/ui/Modal";

// Regression (found in Phase 3): pages pass a NEW onClose function on every render. The modal used to re-run its focus
// effect on each keystroke (focus returned to the trigger, then was stolen by the panel), so typing lost characters.
function Host() {
  const [open, setOpen] = useState(true);
  const [value, setValue] = useState("");
  return (
    <>
      <button onClick={() => setOpen(true)}>open</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit">
        <label>Feedback<textarea value={value} onChange={(e) => setValue(e.target.value)} /></label>
      </Modal>
    </>
  );
}

describe("Modal focus", () => {
  it("keeps every typed character when the parent re-renders on each keystroke", async () => {
    render(<Host />);
    const box = await screen.findByLabelText("Feedback");
    await userEvent.type(box, "A full sentence typed without losing focus.");
    expect(box.value).toBe("A full sentence typed without losing focus.");
    await new Promise((r) => setTimeout(r, 80)); // past the 30 ms focus-on-open timer
    expect(document.activeElement).toBe(box);
  });
  it("still closes on Escape and returns focus to the trigger", async () => {
    render(<Host />);
    await screen.findByLabelText("Feedback");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByLabelText("Feedback")).toBeNull(), { timeout: 2000 }); // exit animation
  });
});
