import type { Client } from "archipelago.js";
import type { NPuzzleSlotData } from "./NPuzzleSlotData";

export type ConnectToAPProps = {
    client: Client;
    setSlotData: (slotData: NPuzzleSlotData | null) => void;
};