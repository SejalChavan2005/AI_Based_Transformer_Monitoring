
import json

notebook_path = "data-pipeline/notebooks/DGA_Data_Exploration.ipynb"

with open(notebook_path, "r", encoding="utf-8") as file:
    notebook = json.load(file)

print("Searching notebook for feature engineering...\n")

for index, cell in enumerate(notebook["cells"]):

    if cell["cell_type"] != "code":
        continue

    source = "".join(cell["source"])

    keywords = [
        "first_half_mean",
        "last_quarter_mean",
        "H2_slope",
        "extract_features",
        "feature_columns"
    ]

    if any(keyword in source for keyword in keywords):
        print(f"\n{'=' * 60}")
        print(f"CODE CELL {index}")
        print("=" * 60)
        print(source)

print("\nNotebook inspection completed.")
