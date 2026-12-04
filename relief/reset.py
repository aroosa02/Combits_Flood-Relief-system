"""python -m relief.reset : forget the current plan and trace."""
from .pipeline import reset

reset()
print("State and saved output cleared.")
