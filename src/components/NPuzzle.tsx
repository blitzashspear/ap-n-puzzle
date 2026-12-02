import React, { useEffect, useRef, useState } from "react";
import { Button } from "react-bootstrap";
import type { NPuzzleBoardProps, NPuzzleProps } from "../types/NPuzzleProps";
import APIcon from "../images/APIcon.png";

const SOUND_MOVE_SQUARE = `${process.env.PUBLIC_URL}/sounds/MoveSquare.wav`;
const SOUND_ILLEGAL_MOVE = `${process.env.PUBLIC_URL}/sounds/IllegalMove.wav`;
const SOUND_RESET_PUZZLE = `${process.env.PUBLIC_URL}/sounds/ResetPuzzle.wav`;
const SOUND_PUZZLE_GOAL = `${process.env.PUBLIC_URL}/sounds/PuzzleGoaled.wav`;

const GRID_TEMPLATES: Record<number, string> = {
    9: "repeat(3, 160px)",
    16: "repeat(4, 120px)",
    25: "repeat(5, 95px)",
    36: "repeat(6, 80px)",
    49: "repeat(7, 67px)",
    64: "repeat(8, 58px)",
    81: "repeat(9, 51px)",
    100: "repeat(10, 45px)"
};
const COOLDOWN_DEATH_LINK = 30000; // 30s
const COOLDOWN_DEATH_LINK_MSG = 5000; // 5s
const COOLDOWN_DATA_STORAGE = 1000; // 1s

function getPuzzleStorageKey(client: NPuzzleProps["client"]): string {
    return `npuzzle-${client.players.self.team}-${client.name}-puzzle`;
}

export function NPuzzle({ client, slotData }: NPuzzleProps): JSX.Element {
    const [storedPuzzle, setStoredPuzzle] = useState<number[][] | null>(null);

    async function fetchPuzzle() {
        if (!client.authenticated || !slotData) {
            return;
        }
        await client.storage.fetch<number[][]>(getPuzzleStorageKey(client))
            .then(storedPuzzle => {
                setStoredPuzzle(storedPuzzle ?? slotData.puzzle);
            })
            .catch(() => {
                setStoredPuzzle(slotData.puzzle);
            });
    }

    useEffect(() => {
        setStoredPuzzle(null);
        fetchPuzzle();
    }, [client, slotData]);

    if (!client.authenticated || !slotData || !storedPuzzle) {
        return <></>;
    }
    return <NPuzzleBoard client={client} slotData={slotData} loadedPuzzle={storedPuzzle} />;
}

function NPuzzleBoard({ client, slotData, loadedPuzzle }: NPuzzleBoardProps): JSX.Element {
    const size = slotData.size;
    const dimSize = Math.sqrt(size);
    const gridTemplate = GRID_TEMPLATES[size];
    const [puzzle, setPuzzle] = useState<number[][]>(loadedPuzzle.map(row => [...row]));
    const [revealed, setRevealed] = useState<string[]>([]);
    const [checkedLocations, setCheckedLocations] = useState<number[]>(client.room.checkedLocations);
    const [deathLinkMessage, setDeathLinkMessage] = useState("");
    const [soundsMuted, setSoundsMuted] = useState(false);
    const soundsRef = useRef(false);
    const lastDeathLink = useRef(0);
    const [puzzleComplete, setPuzzleComplete] = useState(false);
    const [playerStarted, setPlayerStarted] = useState(false);
    const goalPuzzle = Array.from({ length: dimSize }, (_, row) =>
        Array.from({ length: dimSize }, (_, col) => {
            const value = row * dimSize + col + 1;
            return value === size ? 0 : value;
        })
    );

    // Client events.
    useEffect(() => {
        const handleItemsReceived = () => {
            const allItems = client.items.received.map(item => item.name);
            // Adios filler items, and just convert the item name to its number.
            const items = allItems
                .map(item => /^Unlock (\d+)$/.exec(item)?.[1])
                .filter((item): item is string => item !== undefined);
            setRevealed(items);
        };
        const handleLocationsChecked = () => {
            const locations = client.room.checkedLocations;
            setCheckedLocations(locations);
            if (locations.includes(999)) {
                setPlayerStarted(true);
            }
        };

        handleItemsReceived();
        handleLocationsChecked();
        client.items.on("itemsReceived", handleItemsReceived);
        client.room.on("locationsChecked", handleLocationsChecked);

        return () => {
            client.items.off("itemsReceived", handleItemsReceived);
            client.room.off("locationsChecked", handleLocationsChecked);
        };
    }, []);

    // DeathLink
    useEffect(() => {
        if (!slotData.deathLink) return;
        let deathLinkMessageTimeout: ReturnType<typeof setTimeout>;
        const handleDeathLink = (source: string, _time: number, cause?: string) => {
            resetPuzzle();
            setDeathLinkMessage(cause || `${source} died!`);
            if (deathLinkMessageTimeout) {
                clearTimeout(deathLinkMessageTimeout);
            }
            deathLinkMessageTimeout = setTimeout(() => {
                setDeathLinkMessage("");
            }, COOLDOWN_DEATH_LINK_MSG);
        };

        client.deathLink.on("deathReceived", handleDeathLink);

        return () => {
            client.deathLink.off("deathReceived", handleDeathLink);
            if (deathLinkMessageTimeout) {
                clearTimeout(deathLinkMessageTimeout);
            }
        };
    }, []);

    // Checking puzzle locations
    useEffect(() => {
        let totalSolved = 0;
        for (let i = 0; i < dimSize; i++) {
            for (let j = 0; j < dimSize; j++) {
                const val = puzzle[i][j];
                if (revealed.includes(val.toString()) && val === goalPuzzle[i][j]) {
                    if (!checkedLocations.includes(val)) {
                        client.check(val);
                    }
                    totalSolved++;
                }
            }
        }
        for (let i = 1; i <= totalSolved; i++) {
            client.check(1000 + i);
        }
        if (totalSolved === size - 1 && !puzzleComplete) {
            playSound(SOUND_PUZZLE_GOAL);
            setPuzzleComplete(true);
            client.goal();
        }
    }, [puzzle, revealed, checkedLocations, puzzleComplete]);

    // Saving puzzle to datastorage
    async function commitPuzzle() {
        await client.storage
            .prepare(getPuzzleStorageKey(client), puzzle)
            .replace(puzzle)
            .commit();
    }

    useEffect(() => {
        const timeout = setTimeout(commitPuzzle, COOLDOWN_DATA_STORAGE);
        return () => clearTimeout(timeout);
    }, [puzzle]);

    // Arrow key controls
    useEffect(() => {
        // Moving a cell with arrow keys means the cell is going into the blank space.
        const handleKeyDown = (event: KeyboardEvent) => {
            const inTextClient = event.target instanceof Element && event.target.closest(".APTextClient");
            const notArrowKeys = !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key);
            if (inTextClient || notArrowKeys) {
                return;
            }
            event.preventDefault();

            const emptyRow = puzzle.findIndex(row => row.includes(0));
            const emptyCol = puzzle[emptyRow].indexOf(0);
            switch (event.key) {
                case "ArrowLeft":
                    if (emptyCol < dimSize - 1) {
                        movePuzzle(emptyRow, emptyCol + 1);
                    }
                    break;
                case "ArrowRight":
                    if (emptyCol > 0) {
                        movePuzzle(emptyRow, emptyCol - 1);
                    }
                    break;
                case "ArrowUp":
                    if (emptyRow < dimSize - 1) {
                        movePuzzle(emptyRow + 1, emptyCol);
                    }
                    break;
                case "ArrowDown":
                    if (emptyRow > 0) {
                        movePuzzle(emptyRow - 1, emptyCol);
                    }
                    break;
            }
        };
        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [puzzle, puzzleComplete]);

    function movePuzzle(row: number, col: number) {
        if (puzzle[row][col] === 0 || puzzleComplete) {
            // Bro you clicked the blank tile.
            // okay or the puzzle literally doesnt need to be moved anymore, smartass.
            return;
        }
        const newPuzzle = puzzle.map(row => [...row]);
        const theTime = Date.now();
        const targetDirections = [];
        for (let i = 0; i < size; i++) {
            targetDirections.push(
                { row: row - i, col },
                { row: row + i, col },
                { row, col: col - i },
                { row, col: col + i }
            );
        }
        const target = targetDirections.find(
            ({ row: targetRow, col: targetCol }) =>
                newPuzzle[targetRow]?.[targetCol] === 0
        );

        // Found 0, otherwise nuke entire multiworld.
        if (target) {
            let currRow = target.row;
            let currCol = target.col;

            while (currRow !== row || currCol !== col) {
                const nextRow = currRow + Math.sign(row - currRow);
                const nextCol = currCol + Math.sign(col - currCol);

                newPuzzle[currRow][currCol] = newPuzzle[nextRow][nextCol];

                currRow = nextRow;
                currCol = nextCol;
            }
            newPuzzle[row][col] = 0;
            playSound(SOUND_MOVE_SQUARE);
            setPuzzle(newPuzzle);
        } else {
            if (slotData.deathLink && theTime - lastDeathLink.current >= COOLDOWN_DEATH_LINK) {
                lastDeathLink.current = theTime;
                client.deathLink.sendDeathLink(client.name, `${client.name} made an invalid move.`);
            }
            playSound(SOUND_ILLEGAL_MOVE);
        }
    }

    //helper functions
    function playSound(src: string) {
        //by jove bfxr sounds are LOUD
        if (soundsRef.current) {
            return;
        }
        const audio = new Audio(src);
        audio.volume = 0.5;
        void audio.play();
    }

    function cellContent(value: number): React.ReactNode {
        if (value === 0) {
            return "";
        }
        if (revealed.includes(value.toString())) {
            return value;
        }
        return <img src={APIcon} alt="Unrevealed Cell" className="PuzzleCellImage" />;
    }

    function resetPuzzle() {
        setPuzzle(slotData.puzzle.map(row => [...row]));
        playSound(SOUND_RESET_PUZZLE);
    }

    if (!playerStarted) {
        return <div className="NPuzzleContainer">
            <Button
                className="ButtonAP"
                onClick={() => {
                    client.check(999);
                    setPlayerStarted(true);
                }}
            >
                START
            </Button>
        </div>;
    }

    return (
        <div className="NPuzzleContainer">
            {deathLinkMessage}
            <div
                className="PuzzleUI"
                style={{
                    gridTemplateColumns: gridTemplate,
                    gridTemplateRows: gridTemplate
                }}
            >
                {puzzle.map((row, rowIndex) => row.map((value, colIndex) => {
                    const isChecked = checkedLocations.includes(value);
                    const isRevealed = revealed.includes(value.toString());
                    const isSolved = isChecked && isRevealed &&
                        value !== 0 && value === goalPuzzle[rowIndex][colIndex];

                    return (
                        <div
                            key={`${rowIndex}-${colIndex}`}
                            className={`${value === 0 ? "PuzzleBlank" : ""} Size-${size}`}
                            onClick={() => movePuzzle(rowIndex, colIndex)}
                            style={{
                                color: isChecked ? "rgb(0, 200, 50)" : undefined,
                                backgroundColor: isSolved ? "rgb(0, 75, 0)" : undefined
                            }}
                        >
                            {cellContent(value)}
                        </div>
                    );
                }))}
            </div>
            <div className="Settings">
                <Button
                    className="ButtonAP"
                    onClick={() => resetPuzzle()}
                    disabled={puzzleComplete}>
                    RESET PUZZLE
                </Button>
                <Button
                    className="ButtonAP"
                    onClick={() => {
                        soundsRef.current = !soundsRef.current;
                        setSoundsMuted(soundsRef.current);
                    }}>
                    {soundsMuted ? "UNMUTE" : "MUTE"}
                </Button>
            </div>
        </div>
    );
}
