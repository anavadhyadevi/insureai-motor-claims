export function validateDates({ incidentDate, validFrom, validTo, today }) {
  if (incidentDate && today && incidentDate > today) return 'Incident date cannot be in the future.';
  if (validFrom && validTo && validTo <= validFrom) return 'Valid to must be after valid from.';
  if (incidentDate && validFrom && incidentDate < validFrom) return 'Incident date is before the policy starts.';
  if (incidentDate && validTo && incidentDate > validTo) return 'Incident date is after the policy ends.';
  return '';
}
