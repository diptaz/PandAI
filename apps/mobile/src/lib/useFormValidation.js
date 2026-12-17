import { useCallback, useMemo, useState } from 'react';

// Shows a field's error once the user has left it (blur) or pressed submit,
// then keeps it live while they fix it. `validators` maps field names to
// functions of the full values object, returning a message or null.
export function useFormValidation(values, validators) {
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});

  const allErrors = useMemo(() => {
    const result = {};
    for (const [field, validate] of Object.entries(validators)) {
      const message = validate(values);
      if (message) result[field] = message;
    }
    return result;
  }, [values, validators]);

  const errorFor = (field) =>
    serverErrors[field] ?? (touched[field] ? allErrors[field] : undefined);

  const touch = useCallback((field) => setTouched((t) => ({ ...t, [field]: true })), []);

  // Call on submit: reveals every error and returns true when the form is valid.
  const validateAll = useCallback(() => {
    setTouched(Object.fromEntries(Object.keys(validators).map((f) => [f, true])));
    setServerErrors({});
    return Object.keys(allErrors).length === 0;
  }, [validators, allErrors]);

  // Clear a server error as soon as the user edits that field.
  const clearServerError = useCallback(
    (field) => setServerErrors((e) => (field in e ? { ...e, [field]: undefined } : e)),
    [],
  );

  return { errorFor, touch, validateAll, setServerErrors, clearServerError };
}
