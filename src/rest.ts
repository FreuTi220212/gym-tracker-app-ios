import * as Notifications from 'expo-notifications';

/** While the app is open `chime.ts` makes the sound. */
Notifications.setNotificationHandler({
  handleNotification: async () =>
    ({ shouldShowBanner: true, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }),
});

const identifier = 'rest';
let latest = 0;

/** Plans the "rest is over" notification, or removes it. Only the newest call counts. */
export async function scheduleRest(end?: string) {
  const call = ++latest;
  await Notifications.cancelScheduledNotificationAsync(identifier);
  if (!end) return;
  const { granted } = await Notifications.requestPermissionsAsync();
  const seconds = Math.ceil((Date.parse(end) - Date.now()) / 1000);
  if (!granted || call !== latest || seconds < 1) return;
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { title: 'Rest is over', body: 'Next set', sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, repeats: false },
  });
}
