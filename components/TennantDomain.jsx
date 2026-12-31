export function TennantDomain({ url = '', domainOnly = false }) {
  if (domainOnly) {
    return <>your-domain.faableauth.com</>
  }
  return <>https://your-domain.faableauth.com{url}</>
}
