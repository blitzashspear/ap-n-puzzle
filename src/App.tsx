import React, { useEffect, useRef, useState } from "react";
import { Client } from "archipelago.js";
import "./App.css";
import { ConnectToAP } from "./components/ConnectToAP";
import { DownloadAPWorld } from "./components/DownloadAPWorld";
import { APTextClient } from "./components/APTextClient";
import { NPuzzle } from "./components/NPuzzle";
import { NPuzzleSlotData } from "./types/NPuzzleSlotData";

function App(): JSX.Element {
    const client = useRef<Client>(new Client()).current;
    const [slotData, setSlotData] = useState<NPuzzleSlotData | null>(null);

    useEffect(() => {
        const handleDisconnected = () => {
            setSlotData(null);
        };

        client.socket.on("disconnected", handleDisconnected);

        return () => {
            client.socket.off("disconnected", handleDisconnected);
        };
    }, []);

    // Making everything into different components like my uni project was a big fat fucking mistake but im way too far in.
    // God if you are watching please forgive me then reformat everything pretty please i will give you a cookie.
    return (
        <div className="App">
            <h1>n-Puzzle Archipelago</h1>
            <ConnectToAP client={client} setSlotData={setSlotData} />
            <APTextClient client={client} />
            <NPuzzle client={client} slotData={slotData} />
            {!client.authenticated && <DownloadAPWorld />}
        </div>
    );
}

export default App;
