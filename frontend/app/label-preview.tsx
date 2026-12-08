import { type MouseEvent, useEffect, useRef } from "react";
import { Icon } from "./icons";

export function LabelPreview({ id, url, onClose }: { id: number; url: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    heading.current?.focus();
    return () => element?.close();
  }, []);

  function closeOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return;

    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
    if (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom) {
      onClose();
    }
  }

  return (
    <>
      <dialog
        ref={dialog}
        className="label-dialog"
        aria-labelledby="label-preview-heading"
        onClick={closeOnBackdrop}
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
      >
        <div className="dialog-header">
          <h2 id="label-preview-heading" ref={heading} tabIndex={-1}>Label preview</h2>
          <button type="button" className="close-dialog" aria-label="Close preview" onClick={onClose}><Icon name="close" /></button>
        </div>
        <div className="preview-body">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="label-preview" src={url} alt={`USPS shipping label ${id}`} />
        </div>
        <div className="wizard-actions actions">
          <button type="button" className="primary" onClick={() => window.print()}>Print label</button>
        </div>
      </dialog>
      <div className="print-label" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" />
      </div>
    </>
  );
}
