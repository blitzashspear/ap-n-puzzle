from __future__ import annotations
from typing import TYPE_CHECKING
from .options import OPTION_TO_SIZE
from copy import deepcopy
if TYPE_CHECKING:
    from .__init__ import NPuzzleWorld

def generate_puzzle(world: NPuzzleWorld):
    """
    Returns a tuple with the first index being the randomized puzzle, and the second index being the goal puzzle.
    """
    puzzle = []
    n_size = OPTION_TO_SIZE[world.options.size]
    dim_size = int(n_size**0.5)

    # Initial puzzle.
    zero_row = None
    zero_column = None
    if world.options.goal_puzzle == 0: # Normal
        count = 1
        zero_row = dim_size-1
        zero_column = dim_size-1
        for i in range(dim_size):
            puzzle.append([])
            for j in range(dim_size):
                if i*dim_size+j == n_size-1:
                    puzzle[i].append(0)
                else:
                    puzzle[i].append(count)
                    count += 1
    elif world.options.goal_puzzle == 1: # Zero-Start
        count = 1
        zero_row = 0
        zero_column = 0
        for i in range(dim_size):
            puzzle.append([])
            for j in range(dim_size):
                if i*dim_size+j == 0:
                    puzzle[i].append(0)
                else:
                    puzzle[i].append(count)
                    count += 1
    elif world.options.goal_puzzle == 2: # Randomized
        all_numbers = list(range(0, n_size))
        for i in range(dim_size):
            puzzle.append([])
            for j in range(dim_size):
                chosen_number = world.random.choice(all_numbers)
                all_numbers.remove(chosen_number)
                puzzle[i].append(chosen_number)
                if chosen_number == 0:
                    zero_row = i
                    zero_column = j
    goal_puzzle = deepcopy(puzzle)

    # Performing a shit ton of moves on the puzzle.
    # This randomizes it and keeps it valid.
    for _ in range(n_size*1000):
        valid_moves = ["up", "down", "left", "right"]
        if zero_row == 0:
            valid_moves.remove("up")
        elif zero_row == dim_size-1:
            valid_moves.remove("down")
        if zero_column == 0:
            valid_moves.remove("left")
        elif zero_column == dim_size-1:
            valid_moves.remove("right")
        move = world.random.choice(valid_moves)
        match move:
            case "up":
                puzzle[zero_row][zero_column] = puzzle[zero_row-1][zero_column]
                puzzle[zero_row-1][zero_column] = 0
                zero_row -= 1
            case "down":
                puzzle[zero_row][zero_column] = puzzle[zero_row+1][zero_column]
                puzzle[zero_row+1][zero_column] = 0
                zero_row += 1
            case "left":
                puzzle[zero_row][zero_column] = puzzle[zero_row][zero_column-1]
                puzzle[zero_row][zero_column-1] = 0
                zero_column -= 1
            case "right":
                puzzle[zero_row][zero_column] = puzzle[zero_row][zero_column+1]
                puzzle[zero_row][zero_column+1] = 0
                zero_column += 1

    return (puzzle, goal_puzzle)
