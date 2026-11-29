import { Badge, type Tone } from "./ui";
import { BINDING_STATUS, ELEMENT_STATUS, MATERIAL_STATUS, SETTLEMENT_STATUS, label } from "@/lib/labels";

const mt: Record<string, Tone> = { draft: "gray", submitted: "amber", village_approved: "blue", in_library: "green", rejected: "red", withdrawn: "red" };
const bt: Record<string, Tone> = { pending: "amber", active: "green", rejected: "red", disabled: "red" };
const st: Record<string, Tone> = { draft: "gray", issued: "amber", confirmed: "blue", paid: "green", void: "red" };
const et: Record<string, Tone> = { draft: "gray", pending: "amber", bound: "green", disabled: "red" };

export const MaterialStatus = ({ s }: { s: string }) => <Badge tone={mt[s] ?? "gray"}>{label(MATERIAL_STATUS, s)}</Badge>;
export const BindingStatus = ({ s }: { s: string }) => <Badge tone={bt[s] ?? "gray"}>{label(BINDING_STATUS, s)}</Badge>;
export const SettlementStatus = ({ s }: { s: string }) => <Badge tone={st[s] ?? "gray"}>{label(SETTLEMENT_STATUS, s)}</Badge>;
export const ElementStatus = ({ s }: { s: string }) => <Badge tone={et[s] ?? "gray"}>{label(ELEMENT_STATUS, s)}</Badge>;
