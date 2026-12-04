# Custom-domain switch: purissa-sakyant.id

Status: prepared, not activated. The public GitHub URL continues to work. Neither the domain's active nameservers nor GitHub Pages' custom-domain setting has been changed by this preparation.

## DNS to stage at Hostinger

The exact entries are in deployment/hostinger-dns.csv and deployment/domain.json. These are DNS records, not nameservers:

| Type | Name | Value | TTL |
| --- | --- | --- | --- |
| A | @ | 185.199.108.153 | 300 |
| A | @ | 185.199.109.153 | 300 |
| A | @ | 185.199.110.153 | 300 |
| A | @ | 185.199.111.153 | 300 |
| CNAME | www | purissa.github.io | 300 |

Optional IPv6 AAAA values are included separately in deployment/domain.json. If existing apex AAAA records point elsewhere, replace them with all four GitHub values or remove the conflicting old IPv6 records. Replace conflicting website A/ALIAS/ANAME/CNAME values, but preserve unrelated TXT, MX, DKIM and service records. Do not point www at a repository path or add a wildcard.

As checked on 4 December 2026, public nameservers remain ns1.taplink.cc and ns2.taplink.cc, apex A is 178.128.55.225, and no apex MX, TXT, AAAA, CAA or DS answers were returned. This is a point-in-time public check, not a complete DNS-zone export. Inspect the actual Hostinger and Taplink records before the switch.

## Sequence

1. In Hostinger, cancel the open nameserver editing form. Open the DNS records list instead. Hostinger permits preparing its DNS zone while external nameservers are still active.
2. Stage the five records above in Hostinger's zone. Keep Taplink nameservers active while doing this; the old public site continues serving during preparation.
3. Review the staged records. Preserve or copy any additional active service records. Optional account-level GitHub domain verification can be set up using the TXT record shown under GitHub account Settings > Pages. That token must come from GitHub; do not invent one.
4. Coordinate the actual switch: run python scripts/domain-cutover.py --activate with the repository administrator's existing GitHub sign-in available. This sets Pages' custom domain, sets VITE_BASE_PATH=/ and PAGES_CUSTOM_DOMAIN=purissa-sakyant.id, then dispatches the prepared workflow. The build validates root paths, emits the CNAME metadata and page-specific canonical URLs. CNAME in the artifact alone does not configure an Actions-hosted site's custom domain; the helper also updates the Pages setting through the API.
5. Once the root-path deployment succeeds, choose Use Hostinger nameservers in Hostinger and save. Use the account's automatic Hostinger option rather than inventing nameserver names. DNS caches may temporarily serve different versions during propagation. The GitHub project address will redirect to the custom domain after activation; this is why activation is deferred until the coordinated switch.
6. Verify https://purissa-sakyant.id/ and https://www.purissa-sakyant.id/, all direct public routes, loaded images, booking links and Meta events. GitHub automatically attempts certificate provisioning after valid DNS. When its certificate is ready, enable Enforce HTTPS in Settings > Pages or run python scripts/domain-cutover.py --enforce-https.

The helper's default command only prints the plan and makes no changes. --status reads the live Pages setting. It never changes Hostinger DNS or nameservers and does not store GitHub credentials. A non-secret snapshot of prior GitHub settings is kept under ignored .local/ during activation for recovery.

## Build modes already checked

- GitHub preview: VITE_BASE_PATH=/purissa-website/, SITE_DOMAIN empty. No CNAME or premature custom-domain redirect.
- Custom domain: VITE_BASE_PATH=/, SITE_DOMAIN=purissa-sakyant.id. Correct root assets and canonical URLs for all routes. A custom domain with a project-path build is rejected.
- PageView page_name and page_path are normalized independently of the hostname, so the labels remain stable through the domain change.

## Recovery

Keep the existing Taplink subscription/site until the replacement domain is tested. The original nameservers and A record are recorded above. If reverting, coordinate restoring the old nameservers with restoring the previous Pages cname and the two GitHub variable values from .local/domain-before-switch.json, then redeploy the appropriate base-path build. Do not leave the domain pointing at GitHub while removing its Pages custom-domain assignment.

Official references:
- https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site
- https://www.hostinger.com/support/how-to-use-hostingers-dns-zone-editor/
- https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https
