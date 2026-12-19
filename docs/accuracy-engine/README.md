# Accuracy engine checks

Scripts behind the numbers in the doc "Linea accuracy engine: the equations the top apps use".
Plain Python 3, no packages needed except the standard library.

- `hall.py`: my rebuild of Hall's dynamic energy-balance model from its published constants. Run it to see the sanity check against the paper's 100 kg example. It is not the official NIDDK Body Weight Planner and runs a little faster than the paper's example.
- `compare.py`: Linea's date formula against that model for the worked example (185 lb, 30-year-old man, lose 10 lb) at 15%, 20% and 25% body fat.
- `sim.py`: 400 simulated users whose true burn comes from the model, tracked by the measured-burn formula in `src/lib/expenditure.ts`. Prints the median miss in kcal at days 15, 22, 29, 43 and 56.

Run from this folder: `python3 hall.py`, `python3 compare.py`, `python3 sim.py`.
Numbers are from simulation and a rebuilt model, not real users. Beta 1 is where they get tested.
