import { type FormEvent, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

const addresses = [
  ["name", "Full name", "name", true],
  ["street1", "Street address", "address-line1", true],
  ["street2", "Apartment or suite", "address-line2", false],
  ["city", "City", "address-level2", true],
  ["state", "State (2 letters)", "address-level1", true],
  ["zip", "ZIP code", "postal-code", true],
] as const;
const measurements = [
  ["weight", "Weight (oz)"],
  ["length", "Length (in)"],
  ["width", "Width (in)"],
  ["height", "Height (in)"],
] as const;

function AddressFields({ title, section, hidden }: { title: string; section: string; hidden: boolean }) {
  return (
    <fieldset hidden={hidden}>
      <legend>{title}</legend>
      <div className="address-fields">
        {addresses.map(([field, label, autocomplete, required]) => (
          <label key={field} className={["name", "street1", "street2"].includes(field) ? "full" : undefined}>
            {label}
            <input
              name={`${section}.${field}`}
              autoComplete={`section-${section} ${autocomplete}`}
              maxLength={field === "state" ? 2 : field === "zip" ? 10 : 100}
              minLength={field === "state" ? 2 : undefined}
              required={required}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function getAddress(data: FormData, section: string) {
  return {
    ...Object.fromEntries(addresses.map(([field]) => [field, String(data.get(`${section}.${field}`) ?? "").trim()])),
    country: "US",
  };
}

const steps = ["Sender", "Recipient", "Package", "Review"] as const;

export type LabelInput = {
  from_address: ReturnType<typeof getAddress>;
  to_address: ReturnType<typeof getAddress>;
  parcel: Record<string, number>;
};

type Props = {
  disabled: boolean;
  onCreate: (input: LabelInput) => Promise<number>;
  onCreated: (id: number, trigger: HTMLButtonElement | null) => void;
};

export function LabelCreation({ disabled, onCreate, onCreated }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const [review, setReview] = useState<FormData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const reviewing = step === steps.length - 1;

  useEffect(() => {
    if (dialog.current?.open) heading.current?.focus();
  }, [step]);

  function open() {
    dialog.current?.querySelector("form")?.reset();
    setStep(0);
    setReview(null);
    setError("");
    dialog.current?.showModal();
    heading.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const form = event.currentTarget;
    const visibleInputs = Array.from(form.querySelectorAll<HTMLInputElement>("fieldset:not([hidden]) input"));
    if (!visibleInputs.every((input) => input.reportValidity())) return;

    const data = new FormData(form);
    setError("");

    if (!reviewing) {
      setReview(data);
      setStep(step + 1);
      return;
    }

    setSubmitting(true);
    try {
      const id = await onCreate({
        from_address: getAddress(data, "from"),
        to_address: getAddress(data, "to"),
        parcel: Object.fromEntries(measurements.map(([field]) => [field, Number(data.get(field))])),
      });
      dialog.current?.close();
      onCreated(id, trigger.current);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button ref={trigger} type="button" className="primary" disabled={disabled} onClick={open}><Icon name="plus" />Create label</button>
      <dialog
        ref={dialog}
        className="label-dialog"
        aria-labelledby="label-dialog-heading"
        onCancel={(event) => { if (submitting) event.preventDefault(); }}
      >
        <div className="dialog-header">
          <div>
            <p className="dialog-progress">Step {step + 1} of {steps.length}</p>
            <h2 id="label-dialog-heading" ref={heading} tabIndex={-1}>{steps[step]}</h2>
          </div>
          <button type="button" className="close-dialog" aria-label="Close dialog" disabled={submitting} onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <ol className="wizard-steps" aria-label="Label creation steps">
          {steps.map((name, index) => (
            <li key={name} aria-current={index === step ? "step" : undefined}><span aria-hidden="true">{index + 1}</span>{name}</li>
          ))}
        </ol>
        <form className="wizard-form" noValidate onSubmit={submit}>
          <div className="wizard-body">
            {error && <p className="error" role="alert">{error}</p>}
            <AddressFields title="From" section="from" hidden={step !== 0} />
            <AddressFields title="To" section="to" hidden={step !== 1} />
            <fieldset hidden={step !== 2}>
              <legend>Package</legend>
              <div className="measurements">
                {measurements.map(([field, label]) => (
                  <label key={field}>{label}<input name={field} type="number" min="0.01" step="any" required /></label>
                ))}
              </div>
            </fieldset>
            {reviewing && review && (
              <div className="wizard-review">
                {([["Sender", "from"], ["Recipient", "to"], ["Package", null]] as const).map(([title, section], index) => (
                  <section key={title}>
                    <div className="section-header">
                      <h3>{title}</h3>
                      <button type="button" className="text-button" disabled={submitting} onClick={() => { setError(""); setStep(index); }}>
                        Edit {title.toLowerCase()}
                      </button>
                    </div>
                    <dl>
                      {(section ? addresses : measurements).map(([field, label]) => {
                        const value = String(review.get(section ? `${section}.${field}` : field) ?? "").trim();
                        return value && <div key={field}><dt>{label}</dt><dd>{value}</dd></div>;
                      })}
                    </dl>
                  </section>
                ))}
              </div>
            )}
          </div>
          <div className="wizard-actions actions">
            {step > 0 && (
              <button type="button" className="text-button" disabled={submitting} onClick={() => { setError(""); setStep(step - 1); }}>
                Back
              </button>
            )}
            <button className="primary" type="submit" disabled={submitting}>
              {submitting ? "Creating label…" : reviewing ? "Generate test label" : "Next"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
