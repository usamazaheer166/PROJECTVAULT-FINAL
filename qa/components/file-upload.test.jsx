import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { FileUpload } from "@/components/ui/FileUpload";

const file = (name, bytes = 1024, type = "application/pdf") => {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: bytes });
  return f;
};
const drop = (el, files) => fireEvent.drop(el, { dataTransfer: { files } });
const zone = () => screen.getByRole("button", { name: /Upload document/ });
const setup = (props = {}) => {
  const onChange = vi.fn();
  render(<FileUpload files={[]} onChange={onChange} accept=".pdf,.doc,.docx" maxSizeMB={10} {...props} />);
  return onChange;
};

describe("FileUpload client-side validation", () => {
  it("accepts a valid pdf", () => { const cb = setup(); drop(zone(), [file("p.pdf")]); expect(cb).toHaveBeenCalledTimes(1); expect(cb.mock.calls[0][0][0].name).toBe("p.pdf"); });
  it("is case-insensitive on extension", () => { const cb = setup(); drop(zone(), [file("P.PDF")]); expect(cb).toHaveBeenCalled(); });
  it("rejects disallowed extension with alert", () => { const cb = setup(); drop(zone(), [file("a.exe")]); expect(cb).not.toHaveBeenCalled(); expect(screen.getByRole("alert").textContent).toMatch(/isn't an accepted type/); });
  it("rejects double-extension executables (evil.pdf.exe)", () => { const cb = setup(); drop(zone(), [file("evil.pdf.exe")]); expect(cb).not.toHaveBeenCalled(); });
  it("rejects files over the size limit", () => { const cb = setup(); drop(zone(), [file("big.pdf", 10 * 1024 * 1024 + 1)]); expect(cb).not.toHaveBeenCalled(); expect(screen.getByRole("alert").textContent).toMatch(/larger than 10 MB/); });
  it("accepts a file exactly at the limit", () => { const cb = setup(); drop(zone(), [file("edge.pdf", 10 * 1024 * 1024)]); expect(cb).toHaveBeenCalled(); });
  it("single mode keeps only the first valid file", () => { const cb = setup(); drop(zone(), [file("a.pdf"), file("b.pdf")]); expect(cb.mock.calls[0][0]).toHaveLength(1); });
  it("multiple mode appends to existing files", () => {
    const existing = [file("old.pdf")];
    const cb = vi.fn();
    render(<FileUpload files={existing} onChange={cb} accept=".pdf" multiple maxSizeMB={5} />);
    drop(screen.getByRole("button", { name: /Upload document/ }), [file("new.pdf")]);
    expect(cb.mock.calls[0][0].map((f) => f.name)).toEqual(["old.pdf", "new.pdf"]);
  });
  it("keeps valid files and reports the invalid one in a mixed drop (multiple)", () => {
    const cb = vi.fn();
    render(<FileUpload files={[]} onChange={cb} accept=".pdf" multiple />);
    drop(screen.getByRole("button", { name: /Upload document/ }), [file("ok.pdf"), file("bad.txt")]);
    expect(cb.mock.calls[0][0].map((f) => f.name)).toEqual(["ok.pdf"]);
  });
  it("trusts the extension only: a file renamed to .pdf passes (MIME not checked) - server must re-validate", () => {
    const cb = setup(); drop(zone(), [file("script.pdf", 10, "application/x-msdownload")]); expect(cb).toHaveBeenCalled();
  });
  it("zone is keyboard operable (role=button, tabIndex 0)", () => { setup(); expect(zone().getAttribute("tabindex")).toBe("0"); });
  it("lists files with accessible remove buttons", () => {
    const cb = vi.fn();
    render(<FileUpload files={[file("a.pdf")]} onChange={cb} accept=".pdf" />);
    fireEvent.click(screen.getByRole("button", { name: "Remove a.pdf" }));
    expect(cb).toHaveBeenCalledWith([]);
  });
});
