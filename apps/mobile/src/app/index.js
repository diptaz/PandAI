import { Redirect } from 'expo-router';

import { homeRouteFor, useAuth } from '../context/AuthContext';

// App entry: the animated splash runs in the root layout first; by the time
// this renders, the session has been restored.
export default function Index() {
  const { status, user } = useAuth();
  return <Redirect href={status === 'signedIn' ? homeRouteFor(user) : '/selamat-datang'} />;
}
