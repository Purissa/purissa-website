# R2 and GitHub Pages connection

No production account, DNS, bucket, credentials or GitHub settings were changed during implementation. Follow these steps once access is ready.

1. Activate R2 Standard and create a dedicated bucket named purissa-media. Do not use a bucket containing unrelated private files, because its published media/content will be public.
2. Test delivery using its Public Development URL. For production, connect media.purissa-sakyant.id as an R2 custom domain. This requires adding the domain to Cloudflare DNS. Preserve all existing website and email records before changing nameservers; leave the Taplink site active until the replacement is tested. Domain registration remains with Hostinger.
3. Apply docs/r2-cors.json as the bucket's CORS policy. It includes the Windows app at http://127.0.0.1:8765, the Android app at https://localhost, the GitHub Pages origin, and the final website origins. If the GitHub account/origin changes, update this list. Expose ETag: it is needed for conflict checks and multipart uploads.
4. Create R2 S3 credentials with Object Read & Write scoped ONLY to purissa-media. Use an expiring token if practical. The local editor needs its S3 endpoint, bucket name, public media origin, Access Key ID and Secret Access Key. Enter these directly into the local app, not GitHub variables, source code, screenshots or chat. They remain in session memory; no filled .env is needed.
5. Verify the initial content first. The repository contains the original gallery metadata, general image slots and legacy event. Live edits in the old Sites database are not automatically imported. Export/import those before first Save if needed; never initialize over unverified current content. The editor treats an absent site/content.json as a new bucket, but refuses to treat permission/network/malformed-data errors as an empty bucket.
6. In the local admin, connect and edit a test event. Preview is private and in memory. Save uploads selected media and conditionally writes site/content.json using ETag. Concurrent changes cause a conflict instead of silently overwriting. Test a small image and a short MP4, then reopen the editor to check the saved values. Cancel any test publication before a production domain cutover if appropriate.
7. Make the GitHub repository public after reviewing its contents. It must contain no credentials. Set GitHub repository Actions variables VITE_MEDIA_ORIGIN and VITE_BASE_PATH. Start with the project base /purissa-website/ and use the GitHub project address for verification. Enable Settings > Pages > Source: GitHub Actions and run Deploy public website. The dist artifact contains only the public website. Never upload admin-dist/ or the portable admin ZIP as a Pages artifact.
8. Test all public routes, image/video loading and admin Save. The browser uses R2 public GET URLs; editing uses authenticated S3 requests. Do not apply a Cache Everything rule to site/content.json. Unique media filenames avoid stale replacement caches. Published files are intentionally public; CORS is not access control for private files.
9. After testing, connect purissa-sakyant.id in GitHub Pages, verify the domain, preserve existing email DNS, change VITE_BASE_PATH to / and redeploy code once. Enable HTTPS. The media subdomain remains connected to R2. Retest Meta Pixel consent and events on the final public domain.

Content updates do not need a GitHub token or GitHub push. Only website code changes use GitHub deployment. R2 does not automatically compress/convert videos. Upload appropriate MP4s, keep originals backed up separately and monitor R2 storage/request usage. Unused media is not automatically purged, so it continues to count toward storage until deliberately removed.

Actual account connection, content migration, public exposure, production deployment and a real-device upload check remain pending. The supplied R2/Save tests use controlled mocks and cannot prove account-specific configuration.

Official references:
- https://developers.cloudflare.com/r2/buckets/public-buckets/
- https://developers.cloudflare.com/r2/buckets/cors/
- https://developers.cloudflare.com/r2/api/tokens/
- https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
