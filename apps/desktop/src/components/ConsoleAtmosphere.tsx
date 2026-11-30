/** Soft topographic / gradient atmosphere shared by shell + profile picker. */
export default function ConsoleAtmosphere() {
  return (
    <div className="console-atmosphere" aria-hidden>
      <div className="console-atmosphere-wash" />
      <div className="console-atmosphere-topo" />
      <div className="console-atmosphere-glow" />
    </div>
  );
}
