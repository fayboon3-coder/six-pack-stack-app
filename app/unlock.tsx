import { Redirect } from 'expo-router';

/** Old "unlock week 3" screen: with card-up-front trials there's no second paywall, so it forwards to the trial offer. */
export default function Unlock() {
  return <Redirect href="/trial" />;
}
