import type { Client } from "archipelago.js";
import type { NPuzzleSlotData } from "./NPuzzleSlotData";

export type NPuzzleProps = {
    client: Client;
    slotData: NPuzzleSlotData | null;
};

export type NPuzzleBoardProps = {
    client: Client;
    slotData: NPuzzleSlotData;
    loadedPuzzle: number[][];
};