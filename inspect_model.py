
import joblib

model_path = "data-pipeline/models/xgboost_rul_model_v2.pkl"

print("Loading trained XGBoost model...")

model = joblib.load(model_path)

print("\nModel loaded successfully!")
print("Model type:", type(model))
print("Expected input features:", model.n_features_in_)

if hasattr(model, "feature_names_in_"):
    print("\nFeature names:")
    print(model.feature_names_in_)

print("\nModel parameters:")
print(model.get_params())
