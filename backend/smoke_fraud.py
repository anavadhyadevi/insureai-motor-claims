"""Manually score synthetic examples with the existing saved fraud artifact.

Run from the repository root with the preinstalled backend environment:
    python -m backend.smoke_fraud

The extra profile values below are synthetic Kaggle-shaped inputs for exercising score
variation; production claim data does not contain these demographic/vehicle fields.
"""
from datetime import date, datetime, timezone
from types import SimpleNamespace

from backend.services.fraud import build_claim_features, load_scorer, score_features


def make_example(label: str, incident: date, created: datetime, profile: dict):
    claim = SimpleNamespace(
        incident_date=incident,
        created_at=created,
        policy=SimpleNamespace(valid_from=date(incident.year, 1, 1)),
    )
    row = build_claim_features(claim).astype(object)
    for column, value in profile.items():
        row.loc[0, column] = value
    return label, row


def main():
    profiles = [
        ("sample", {"Make": "Honda", "AccidentArea": "Urban", "Sex": "Male", "MaritalStatus": "Married",
                    "Age": 35, "Fault": "Policy Holder", "VehicleCategory": "Sedan", "VehiclePrice": "20000 to 29000",
                    "DriverRating": 2, "PastNumberOfClaims": "none", "AgeOfVehicle": "3 years",
                    "AgeOfPolicyHolder": "31 to 35", "PoliceReportFiled": "No", "WitnessPresent": "No",
                    "AgentType": "Internal", "NumberOfSuppliments": "none", "AddressChange_Claim": "no change",
                    "NumberOfCars": "1 vehicle", "BasePolicy": "Collision"}),
        ("varied-1", {"Make": "Ford", "AccidentArea": "Rural", "Sex": "Female", "MaritalStatus": "Single",
                      "Age": 22, "Fault": "Third Party", "VehicleCategory": "Sport", "VehiclePrice": "less than 20000",
                      "DriverRating": 1, "PastNumberOfClaims": "2 to 4", "AgeOfVehicle": "more than 7",
                      "AgeOfPolicyHolder": "21 to 25", "PoliceReportFiled": "Yes", "WitnessPresent": "Yes",
                      "AgentType": "External", "NumberOfSuppliments": "3 to 5", "AddressChange_Claim": "under 6 months",
                      "NumberOfCars": "2 vehicles", "BasePolicy": "Liability"}),
        ("varied-2", {"Make": "BMW", "AccidentArea": "Urban", "Sex": "Male", "MaritalStatus": "Divorced",
                      "Age": 63, "Fault": "Policy Holder", "VehicleCategory": "Utility", "VehiclePrice": "more than 69000",
                      "DriverRating": 4, "PastNumberOfClaims": "more than 4", "AgeOfVehicle": "6 years",
                      "AgeOfPolicyHolder": "over 65", "PoliceReportFiled": "No", "WitnessPresent": "No",
                      "AgentType": "External", "NumberOfSuppliments": "more than 5", "AddressChange_Claim": "1 year",
                      "NumberOfCars": "3 to 4", "BasePolicy": "All Perils"}),
        ("varied-3", {"Make": "Toyota", "AccidentArea": "Rural", "Sex": "Female", "MaritalStatus": "Married",
                      "Age": 44, "Fault": "Third Party", "VehicleCategory": "Sedan", "VehiclePrice": "40000 to 59000",
                      "DriverRating": 3, "PastNumberOfClaims": "1", "AgeOfVehicle": "2 years",
                      "AgeOfPolicyHolder": "41 to 50", "PoliceReportFiled": "Yes", "WitnessPresent": "No",
                      "AgentType": "Internal", "NumberOfSuppliments": "1 to 2", "AddressChange_Claim": "2 to 3 years",
                      "NumberOfCars": "5 to 8", "BasePolicy": "Collision"}),
    ]
    rows = []
    for index, (label, profile) in enumerate(profiles):
        incident = date(2026, 2 + index, 10 + index)
        created = datetime(2026, 3 + index, 1 + index, tzinfo=timezone.utc)
        _, row = make_example(label, incident, created, profile)
        rows.append(row)
    scorer = load_scorer()
    # score_features is row-oriented, so score each synthetic example through the same adapter.
    scores = [float(score_features(scorer, row)[0]) for row in rows]
    for (label, _), score in zip(profiles, scores):
        print(f"{label}: {score:.6f} ({score * 100:.2f}%)")


if __name__ == "__main__":
    main()
