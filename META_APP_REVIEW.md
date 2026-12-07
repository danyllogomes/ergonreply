# Meta App Review notes

You only need App Review if you want people who are not testers on your app to connect their own Instagram accounts. If you run ErgonReply for your own accounts, skip this. See the "Letting other people use your instance" section of [docs/setup.md](docs/setup.md).

ErgonReply uses the official Instagram API to send a private reply to someone who comments on a connected professional account's post or reel.

## Permissions to request

- `instagram_business_basic`
- `instagram_business_manage_comments`
- `instagram_business_manage_messages`

## Permission justifications

Paste these into the App Review request, adjusted to your wording.

`instagram_business_basic`. We use this to identify the connected Instagram professional account after the user authorizes through Instagram business login, so we can associate the account with their workspace and show which account each automation belongs to.

`instagram_business_manage_comments`. When a follower comments a keyword the account owner configured on the owner's own post or reel, we receive the comment through the comments webhook and, if the owner enabled it, post a public reply under that comment. We only act on comments on the connecting account's own media.

`instagram_business_manage_messages`. After a follower comments a configured keyword, we send that follower a one-time private reply with content the account owner set up, typically a link or answer the follower asked for by commenting. This is the standard Instagram comment-to-DM flow. We send one reply per matching comment and respect Meta's rate limits.

## Screencast script

Record on your published app, real accounts, one take, about two to three minutes. Narrate each step.

1. Sign in with an email magic link.
2. Go to Settings and click Connect Instagram. Show the consent screen with the permissions being granted.
3. Create a campaign on a recent post with keyword `LINK`, a DM message, and save.
4. On a second phone or account, comment `LINK` on that post.
5. Show the second account receiving the DM, and the public reply appearing under the comment.
6. Back in the app, show the DM Logs page with the SENT row.

Reviewers want to see the permission produce a real result for a real user. This flow does that directly.

## Compliance positioning

- The app never scrapes Instagram and never asks for a password.
- It only sends a reply when someone comments on the connected account's own content.
- Tokens are encrypted at rest with AES-256-GCM.
- Users can disconnect Instagram from Settings.
- Per-account rate limiting and deduplication prevent spammy behavior.

## Business verification

Meta usually requires business verification before granting Advanced Access. It asks for a document proving a legal entity: a business registration or license, articles of incorporation, a business tax document, or a business bank statement. If you do not have a registered business, you cannot complete this step, and the practical path is to run ErgonReply for your own accounts instead, which never needs review.

## Ads and results (Marketing API and Conversions API)

Tessera reads each connected ad account to show, per ad, what it cost and what the people it brought became (qualified lead, sent to the CRM, client). It recommends pausing, keeping or scaling, and, only when the account owner chooses it, applies those changes.

Until the app has full access, only people with a role in the Meta app can connect, and only the ad accounts they have. No review is needed for that. Review is needed to open it to clients.

### Setup in the Meta app

1. In the App Dashboard, add the **Marketing API** product.
2. Facebook Login for Business: add `https://<your-domain>/api/ads/callback` to the valid OAuth redirect URIs.
3. Either create a login configuration with `ads_read`, `ads_management` and `business_management` and set its ID in `META_ADS_LOGIN_CONFIG_ID`, or leave it empty and Tessera asks for those permissions in the scope.
4. For the Conversions API, the Instagram connection (Unified login) needs `instagram_manage_events`, or a token with it can be pasted per account in Settings → Business.
5. Optional, for notices by e-mail when the automatic mode acts: `RESEND_API_KEY` and `EMAIL_FROM` (a sender on a domain verified in Resend).

### Permissions to request

- `ads_read`
- `ads_management`
- `business_management`
- `instagram_manage_events`

### Permission justifications

`ads_read`. The business owner (or the agency serving them) connects their ad account. Tessera reads campaigns, ad sets, ads and daily insights (spend, impressions, reach, frequency, clicks, messaging conversations started) to show, next to each ad, how many of the people it brought to Instagram Direct were qualified, sent to the CRM and became clients, and what each of those cost.

`ads_management`. Optional and off by default. The owner chooses, per ad account, between "only recommend", "act with approval" (each change waits for their click) and "automatic within limits" (only in campaigns they select, budgets grow at most a set percentage a day and never above a daily cap they set). Tessera only pauses or resumes ads and ad sets, changes daily budgets and copies an ad set the owner approved. It never creates campaigns from scratch and never deletes anything. Every change is logged and can be undone for 24 hours.

`business_management`. Needed to list the ad accounts of the business portfolios the person manages, so they can pick which ones to connect.

`instagram_manage_events`. When a Direct conversation started by an ad becomes a qualified lead or a sale, Tessera sends one event (QualifiedLead or Purchase with the value) through the Conversions API for business messaging, with `action_source=business_messaging` and `messaging_channel=instagram`, so the business can measure its ads by real results. Each event is sent once per lead; nothing is sent unless the owner turns it on.

### Screencast script (ads)

1. Settings → Integrations → Connect ad account. Show the Facebook consent screen with the ads permissions.
2. Pick the ad account and the Instagram account it serves.
3. Open Results → Ads: spend, conversations, qualified leads and clients per ad, and a recommendation with its reason.
4. Switch the account to "Act with approval", click Apply on a recommendation, show the change in Ads Manager, then Undo it.
5. Settings → Business → Send results to Meta: show the dataset and an event sent after a lead is marked as a client.
