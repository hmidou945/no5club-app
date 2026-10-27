"use client";

import type { ConsentChoices } from "../lib/privacy";

export function ConsentBlock({
  value,
  onChange,
  creator,
  disabled = false,
}: {
  value: ConsentChoices;
  onChange: (value: ConsentChoices) => void;
  creator: boolean;
  disabled?: boolean;
}) {
  return (
    <fieldset className="consent-block" disabled={disabled}>
      <legend>Privacy and consent</legend>
      <label>
        <input
          type="checkbox"
          checked={value.privacy}
          onChange={(event) =>
            onChange({ ...value, privacy: event.target.checked })
          }
          required
        />
        <span>
          I have read and agree to the N°5 CLUB{" "}
          <a href="/privacy" target="_blank" rel="noopener noreferrer">
            Privacy Policy
          </a>
          . I understand my data is used to match me with collaborations and
          manage my membership. I consent to this processing as described in the
          policy. I can withdraw my consent at any time.
          {creator && (
            <> If I have provided a cultural background, I explicitly consent to
              N°5 CLUB using it to match me with suitable collaborations. Providing
              it is optional: I can leave it blank or choose &quot;Prefer not to say&quot;
              and still register. I can withdraw this consent at any time.</>
          )}
        </span>
      </label>
      {creator && (
        <label>
          <input
            type="checkbox"
            checked={value.contact}
            onChange={(event) =>
              onChange({ ...value, contact: event.target.checked })
            }
          />
          <span>
            I&apos;d like N°5 CLUB to contact me about collaborations via
            WhatsApp, email or phone. I can withdraw this at any time.{" "}
            <em>Optional</em>
          </span>
        </label>
      )}
      {creator && (
        <label>
          <input
            type="checkbox"
            checked={value.adult}
            onChange={(event) =>
              onChange({ ...value, adult: event.target.checked })
            }
            required
          />
          <span>I confirm I am 18 years or older.</span>
        </label>
      )}
    </fieldset>
  );
}
