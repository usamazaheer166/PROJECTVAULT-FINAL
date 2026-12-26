"use client";

import { TriangleAlert } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

/** Replaces window.confirm. `tone="danger"` styles destructive actions. */
export function ConfirmationDialog({ open, onClose, onConfirm, title, description, confirmLabel = "Confirm", tone = "primary", children }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      <div className="flex gap-3">
        {tone === "danger" && <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />}
        <p className="text-sm leading-relaxed text-mist">{description}</p>
      </div>
      {children}
    </Modal>
  );
}
