

## State-dispatch readability pass

A separate `states` pass (`--no-states` disables it) recognizes a state register copied into a comparison temporary, a chained set of large-integer state comparisons, and a common dispatcher re-entry. It only rewrites the dispatcher when its cases and return-to-entry transitions can be followed without ambiguous external jumps; otherwise it leaves the source unchanged. It does not key behavior on prototype numbers or particular state constants.

On the current RAW lift it reconstructed two state machines. The `state machines unflattened=2` report count is the number of prototype dispatchers rewritten, not the number of cases. `test_raw_lift_pipeline_matches_expected_output_byte_for_byte` and the state-pass independence/counter test pass after the rewrite.
