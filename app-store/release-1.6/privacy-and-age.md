# App Privacy and age rating for 1.6

The API can't change App Privacy, so these answers are typed in by hand. They belong to the app, not to a version, and show at
once: change them just before 1.6 is submitted, after 1.5 is out. Reasons for the room data are in
[`../search-1.6/app-privacy.md`](../search-1.6/app-privacy.md), for Pro in [`../metadata/12-app-privacy.txt`](../metadata/12-app-privacy.txt).

## App Privacy → Edit

1. Do you or your third-party partners collect data from this app? **Yes, we collect data from this app**
2. Exactly three data types:
   - Identifiers → **User ID** (nickname in a room, RevenueCat's random id)
   - User Content → **Gameplay Content** (avatar and answers in a room)
   - Purchases → **Purchase History** (whether Pro is active)
3. The same answers for each: used for **App Functionality** only, linked to the user's identity **No**, used for tracking **No**.

The product page then says "Data Not Linked to You: Purchases, Identifiers, User Content".

## Age rating

Nothing has to change. Checked on 25 December 2026 against
[Apple's definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/):

| Question | Answer | Why |
|---|---|---|
| Messaging and Chat | No | "Users can directly communicate with one another". Rooms have no chat. |
| User-Generated Content | No | "Broad distribution of content created by users". A nickname of 14 characters, filtered, seen only by at most nine people who have the code, isn't broad distribution. |
| Social Media | No | No feed, no profiles. |
| Contests | None | No prizes. |
| Sexual Content or Nudity | Infrequent | As before: intimate anatomy, hidden until turned on. |

If App Review sees nicknames as user-generated content, answer Yes there: the filter, removing players and the support address
are what its guideline 1.2 asks for.
