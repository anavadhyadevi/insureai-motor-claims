# InsureAI Motor Claims ER diagram

This Chen-style diagram is based on the SQLAlchemy table definitions in `backend/models.py`. Rectangles are entities, ellipses are attributes, and diamonds are foreign-key relationships. Underlined attributes are primary keys; `FK` marks a foreign key. `?` means nullable. Relationship cardinalities are shown at both ends.

Open [er_diagram.svg](er_diagram.svg) in a browser or an SVG-capable editor to zoom in. The SVG is a standalone, scalable diagram.

## Notes

- `auth_events` has a composite primary key: `event`, `user_id`, `session_id`, and `timestamp`. Its `user_id` and `session_id` columns are not declared as foreign keys in the current models.
- `fraud_results.duplicate_of` is an optional self-reference to `claims.claim_id`.
- Some tables have no ORM `relationship()` property, but their declared foreign keys are included in the relationship list.
- JSON attributes (for example `evidence`, `box`, and `details`) are shown as single attributes; their internal structure is not relationally modeled.
