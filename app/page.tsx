import { loadSample } from "@/lib/sample";
import { HandoverView } from "./handover-view";

export default function Home() {
  return <HandoverView sample={loadSample()} mornings={["2026-05-29", "2026-05-30"]} />;
}
