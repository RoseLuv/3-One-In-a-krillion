const ZONES = Intl.supportedValuesOf("timeZone");

export function TimezoneSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  // Include "UTC" and any stored value the browser does not list.
  const options = [...new Set(["UTC", value, ...ZONES])].filter(Boolean);
  return (
    <select className="input" required value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((zone) => (
        <option key={zone}>{zone}</option>
      ))}
    </select>
  );
}
