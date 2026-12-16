type Props = {
  /**
   * Who's Playing / auth: no transform animations — full-bleed CSS motion on
   * weak iGPU was a permanent Not Responding busy-cursor class (0.2.122).
   */
  staticMotion?: boolean;
};

/** Soft topographic / gradient atmosphere shared by shell + profile picker. */
export default function ConsoleAtmosphere({
  staticMotion = false,
}: Props) {
  return (
    <div
      className={
        staticMotion
          ? "console-atmosphere is-static"
          : "console-atmosphere"
      }
      aria-hidden
    >
      <div className="console-atmosphere-wash" />
      <div className="console-atmosphere-topo" />
      <div className="console-atmosphere-glow" />
    </div>
  );
}
