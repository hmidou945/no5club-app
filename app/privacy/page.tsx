import type { Metadata } from "next";
import { policyText } from "./policy-content";

export const metadata: Metadata = {
  title: "Privacy Policy | N°5 CLUB",
  description:
    "N°5 CLUB Privacy Policy, version 1.0, effective 26 October 2026.",
};

export default function PrivacyPage() {
  const [title, effective, ...blocks] = policyText.split(/\n\s*\n/);
  return (
    <main className="privacy-page" lang="en">
      <a href="/" aria-label="N°5 CLUB home">
        <img
          src="/n5club-wordmark.png"
          alt="N°5 CLUB"
          width="228"
          height="52"
        />
      </a>
      <article>
        <h1>{title}</h1>
        <p className="privacy-effective">{effective}</p>
        {blocks.map((block, index) =>
          /^\d+\. /.test(block) ? (
            <h2 key={index}>
              <strong>{block}</strong>
            </h2>
          ) : block.startsWith("* ") ? (
            <ul key={index}>
              {block.split("\n").map((line, item) => (
                <li key={item}>{line.slice(2)}</li>
              ))}
            </ul>
          ) : (
            <p key={index}>{block}</p>
          ),
        )}
      </article>
    </main>
  );
}
