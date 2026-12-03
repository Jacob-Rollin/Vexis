import ControllersSettings from "./ControllersSettings";

type Props = {
  compact?: boolean;
  vexisOwnsGuide?: boolean;
  guideBusy?: boolean;
  onOwnsGuideChange?: (next: boolean) => void;
};

/** @deprecated Prefer ControllersSettings — kept for existing imports. */
export default function ControllersPanel(props: Props) {
  return <ControllersSettings {...props} />;
}
