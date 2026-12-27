# Rules for வாசகர் வட்டம்

How the weekly meeting goes from announcement to podcast to vasagar.in. For anyone, person or AI agent, who does this work.
This repository is public: never put passwords, cookies, recordings or private notes in it.

`N` is the meeting (கூட்டம்) number. On the owner's computer the final audio is `D:\vasagar vattam\Spotify\Space N.mp3` and the poster is `D:\vasagar vattam\Posters\N.png`.

## Posters
- Make the pictures in Gemini (gemini.google.com, the owner's account), not with OpenBot credits. If Gemini is signed out or at its limit, tell the owner instead of switching.
- Crop the Gemini picture so its star mark (bottom right) is outside the frame, as in poster 45. Crop only, no retouching.

## Space announcements on X
- Take the type, story, author, reader and story link from the booking sheet, schedule the recorded Space for the booked date (9:30 PM IST), then post it as @vasagar_vattam in the layout of https://x.com/vasagar_vattam/status/2136528684135981436.
- Never leave a gap between the lines of that post: no blank lines, and the Space link goes on the line right after the last text line.
- Always post the story link as a one-line reply under the announcement: "கதை இணைப்பு: <link>".

## Podcast episodes
- "publish N" from the owner approves three things: publishing on Spotify, the X reply as @vasagar_vattam, and adding N to vasagar.in.
- Before publishing, always ask the owner who spoke (X handles), so they can be tagged in the X reply.
- Publish on the show X வாசகர் வட்டம் at creators.spotify.com. Always upload the owner's edited MP3 in its original quality, never a lower-bitrate copy. If it is over 100 MB, the owner picks the file on the upload page.
- Title: "கூட்டம் N: <type> வாசிப்பு . <story> . <author> . வாசிப்பவர்: @<reader>". Copy the description HTML from the last episode (`<br />` lines, linked reader handle, date, கதை இணைப்பு link). Season 1, episode N.
- Post the Spotify link on X as a reply below the story-link post (கதை இணைப்பு), not below the main Space post.
- That reply is: "Podcast Link: ", a line break, the open.spotify.com/episode/… URL, a blank line, then the X handles of everyone who spoke, with the poster attached. No other text, no emojis. Example: https://x.com/vasagar_vattam/status/2134577312037527786

## Adding a published meeting to vasagar.in
- Only add a meeting whose Spotify episode is live and whose poster the owner approved.
- By hand: open `Add episode.bat`, fill in the four boxes, check the preview, press Publish.
- By an agent: run `git pull --ff-only`, then
  `py -X utf8 tools/add_meeting.py --n N --date YYYY-MM-DD --post <announcement post id> --episode <Spotify episode id> --length <h:mm:ss> --title "<exact Spotify title>" --story-link "<resolved link>"`.
  It updates the data, posters, sound ring and `?v=` numbers; it does not commit or push.
- Get the exact title from `https://open.spotify.com/oembed?url=<episode link>` and the length from ffprobe on the MP3.
- Stage only the files it changed, commit "Add meeting N: <story>", push main, wait for the Pages build, and check that https://vasagar.in shows N. Change nothing else on the site.
