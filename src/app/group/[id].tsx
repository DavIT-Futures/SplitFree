import { Redirect, useLocalSearchParams } from 'expo-router';

import { setCurrentGroup } from '@/group/current';

/** Old links to a group: make it the current group and show its expenses. */
export default function GroupLink() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (id) setCurrentGroup(id);
  return <Redirect href="/" />;
}
