# App Privacy answers for 1.6 (live rooms)

Checked on 25 December 2026 against Apple's page [App privacy details](https://developer.apple.com/app-store/app-privacy-details/).

Until 1.5 the answer is "Data Not Collected". From 1.6 that is no longer right.

## Why

- Apple: "Collect" means "transmitting data off the device in a way that allows you and/or your third-party partners to access it
  for a period longer than what is necessary to service the transmitted request in real time". A room keeps the nickname, the
  avatar and the answers for as long as it is open. That is short, but longer than one request.
- Apple also says: "Your app includes game saves, multiplayer matching, or gameplay logic. Declare Gameplay Content on your label."
- A nickname is what Apple calls a screen name, which belongs to "User ID".
- The exception for optional disclosure doesn't fit: it is for infrequent cases that are not part of the app's main functions.
- The IP address is not declared: it is used for about a minute against abuse and not kept, and Apple says data that is
  "sent on a server call and not retained" need not be disclosed.
- Game Center data goes to Apple, not to us.

## What to choose (App Store Connect → App Privacy → Edit)

1. Do you or your third-party partners collect data from this app? **Yes, we collect data from this app**
2. Data types, only these two:
   - Identifiers → **User ID**
   - User Content → **Gameplay Content**
3. For each of the two:
   - Used for: **App Functionality** only
   - Linked to the user's identity? **No** (no account; the room is deleted and nothing connects two rooms)
   - Used for tracking? **No**

The product page then says "Data Not Linked to You: Identifiers, User Content".

## When

The answers belong to the app, not to a version, and show at once. Change them just before submitting 1.6, not while 1.5 is the
newest version, because 1.5 sends nothing to us. `ios/App/App/PrivacyInfo.xcprivacy` already says the same.

If 1.6 also sells Pro through RevenueCat, add Purchases → **Purchase History** as well (App Functionality, not linked, no
tracking); see `../metadata/12-app-privacy.txt`.

## Age rating

The questionnaire also asks about messaging and about content made by users. There is no chat or messaging. A nickname is the only
text one player can show another, only inside a room they were invited to, and it is filtered. Read Apple's explanation next to the
question about user-generated content before answering it.
