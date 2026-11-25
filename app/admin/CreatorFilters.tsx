import { countryOptions, creatorSteps, culturalBackgroundOptions, languageOptions } from "../lib/creator-options";
import { FOLLOWER_RANGES } from "../lib/follower-ranges";

const groups = [
  ["cultural_background", "Culture Background", culturalBackgroundOptions],
  ["followers", "Followers", [...FOLLOWER_RANGES.keys()]],
  ["nationality", "Nationality", countryOptions.map(country => country.name)],
  ["collaboration_types", "Collab", creatorSteps[7].options],
  ["interests", "Interest", creatorSteps[1].options],
  ["languages", "Language", languageOptions],
  ["location", "Location", creatorSteps[2].options],
  ["creator_types", "Creator Type", [...creatorSteps[0].options].sort()],
] as const;

export type CreatorFilterState = Record<string, string[]>;
type Profile = Record<string, unknown>;

function values(profile: Profile, key: string): string[] {
  const value = profile[key];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.filter(item => typeof item === "string");
  if (key === "followers" && value && typeof value === "object") return Object.values(value).filter(item => typeof item === "string");
  return [];
}

export function matchesCreatorFilters(profile: Profile, filters: CreatorFilterState, from: string, to: string) {
  const audiences = values(profile, "followers");
  const withinRange = (value: string) => {
    const start = FOLLOWER_RANGES.get(value) ?? Number(value.replaceAll(",", "").match(/^\d+/)?.[0] ?? NaN);
    return (!from || start >= Number(from)) && (!to || start <= Number(to));
  };
  if ((from || to) && !audiences.some(withinRange)) return false;
  return Object.entries(filters).every(([key, selected]) => !selected.length || values(profile, key).some(value => selected.includes(value)));
}

export function CreatorFilters({profiles, sensitive, filters, onChange, from, to, onFrom, onTo}: {
  profiles: Profile[]; sensitive: boolean; filters: CreatorFilterState;
  onChange: (next: CreatorFilterState) => void; from: string; to: string;
  onFrom: (next: string) => void; onTo: (next: string) => void;
}) {
  return <div className="directory-filter-groups">
    {groups.filter(([key]) => sensitive || !["nationality", "cultural_background"].includes(key)).map(([key, title, options]) => {
      const selected = filters[key] ?? [];
      const choices = Array.from(new Set([...options, ...profiles.flatMap(profile => values(profile, key))]));
      return <details key={key}><summary>{title}{selected.length ? " (" + selected.length + ")" : ""}</summary>
        <div>{key === "followers" && <fieldset><legend>Reported follower range</legend>
          <label>From<input type="number" min="0" value={from} onChange={event => onFrom(event.target.value)} /></label>
          <label>To<input type="number" min="0" value={to} onChange={event => onTo(event.target.value)} /></label>
        </fieldset>}
        {choices.map(value => <label key={value}><input type="checkbox" checked={selected.includes(value)} onChange={event =>
          onChange({...filters, [key]: event.target.checked ? [...selected, value] : selected.filter(item => item !== value)})} />{value}</label>)}</div>
      </details>;
    })}
  </div>;
}
