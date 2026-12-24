# PocketAlbum reference-image rights review (December 24, 2026)

**Results: an evidence-based attribution review, not a warranty of rights or legal opinion.** The repository's 254 bundled reference image files (including sample/test crops) map to 161 distinct Wikimedia Commons source file records. Queried the current source license metadata for every record using Wikimedia Commons' public MediaWiki API. All 254 records mapped to source credits; all 161 source records returned metadata.

| Result | Bundled reference files | Release treatment |
|---|---:|---|
| Recorded license matches source metadata, no additional restriction flag | 246 | Retain source, author, license and adaptation attribution. |
| Previously recorded CC license; source now lists public domain | 6 | Retain prior, stricter CC credit/license conditions rather than treating this as a blanket permission to remove attribution. Legacy Lincoln, Morgan and Indian Head sample reference faces only. |
| Current Commons metadata lists public domain with additional currency restrictions | 2 | Hold the Presidential Dollar and 50 State Quarters series photos out of the public build pending confirmation of applicable United States Mint design-use conditions. Retain album metadata and a dated placeholder. |
| Previously identified external preview-only hotlinks | 16 remote URLs, not bundled files | Already disabled in production; do not reinstate until permission or an appropriate licensed replacement is documented. |

The per-image inventory is shipped at `/licenses/reference-images.txt`, together with the original source credit files and DM Sans and Newsreader font licenses. It identifies the source URL, creator credit, license, whether an image was cropped/resized, and holds. ShareAlike obligations remain attached to individual derived photographs. The app and listing do not imply affiliation or endorsement by the U.S. Mint, grading companies, or source institutions.

The two additional held series assets stay in repository source for review but are omitted from production's generated `dist` directory and are not rendered by the release app. No collector-uploaded photo or album data has been removed. The 16 externally sourced preview URLs are not fetched by the release series renderer. Genuine collector-uploaded images remain the account holder's responsibility under the community rules.

## Source policies and outstanding review

- [Wikimedia Commons reuse guidance](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia) explains verification responsibility and license conditions. Commons metadata does not independently establish all underlying design rights.
- [Creative Commons attribution guidance](https://wiki.creativecommons.org/Recommended_practices_for_attribution) and [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) inform the retained credit and adaptation notices.
- [U.S. Mint terms](https://www.usmint.gov/resources/terms-of-use) note that certain coin designs have assigned or third-party rights. [Circulating Coin Design Use Policy](https://www.usmint.gov/news/image-library/circulating-coin-design-use-policy) and [Presidential Dollar Design Use Policy](https://www.usmint.gov/content/usmint/us/en/news/image-library/presidential-dollar-coin-design-use-policy.html) require non-misleading use and address credit conditions. The two flagged assets are withheld conservatively, not declared infringing. Some underlying designs, trademarks or commercial/promotion uses may need further review.
- [Google Play intellectual property policy](https://support.google.com/googleplay/android-developer/answer/9888072) requires appropriate rights to app and store content. Review the actual final screenshots, source permissions, news-feed/media rights and source-provided attribution before submitting. Mock/test collector pictures must not be presented as a user's certified specimen.

No rights-holder has been contacted, no new image has been downloaded, and no image permission has been purchased.
