type Props = {
  /**
   * Who's Playing / auth: no transform animations — full-bleed CSS motion on
   * weak iGPU was a permanent Not Responding busy-cursor class (0.2.122).
   * Also skips the repeating-radial topo layer (still expensive to paint
   * when static) so first picker/auth frames stay cheap after 0.2.123.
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
      {/* Topo repeating-radial is a full-viewport paint cost even without
          animation — omit on picker/auth; shell keeps the living look. */}
      {staticMotion ? null : <div className="console-atmosphere-topo" />}
      <div className="console-atmosphere-glow" />
    </div>
  );
}
