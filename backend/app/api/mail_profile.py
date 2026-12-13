from fastapi import APIRouter, Depends
from fastapi.responses import Response

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.services.dms_env import read_mailserver_env

router = APIRouter(prefix="/mail-profile", tags=["mail-profile"])
settings = get_settings()

_THUNDERBIRD_AUTOCONFIG = """\
<?xml version="1.0" encoding="UTF-8"?>
<clientConfig version="1.1">
  <emailProvider id="{domain}">
    <domain>{domain}</domain>
    <displayName>{domain} Mail</displayName>
    <displayShortName>{domain}</displayShortName>
    <incomingServer type="imap">
      <hostname>{hostname}</hostname>
      <port>993</port>
      <socketType>SSL</socketType>
      <authentication>password-cleartext</authentication>
      <username>%EMAILADDRESS%</username>
    </incomingServer>
    <incomingServer type="pop3">
      <hostname>{hostname}</hostname>
      <port>995</port>
      <socketType>SSL</socketType>
      <authentication>password-cleartext</authentication>
      <username>%EMAILADDRESS%</username>
    </incomingServer>
    <outgoingServer type="smtp">
      <hostname>{hostname}</hostname>
      <port>465</port>
      <socketType>SSL</socketType>
      <authentication>password-cleartext</authentication>
      <username>%EMAILADDRESS%</username>
    </outgoingServer>
  </emailProvider>
</clientConfig>
"""

_IOS_MOBILECONFIG = """\
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>EmailAccountDescription</key>
      <string>{domain} Mail</string>
      <key>EmailAccountName</key>
      <string>{domain}</string>
      <key>EmailAccountType</key>
      <string>EmailTypeIMAP</string>
      <key>EmailAddress</key>
      <string>user@{domain}</string>
      <key>IncomingMailServerHostName</key>
      <string>{hostname}</string>
      <key>IncomingMailServerPortNumber</key>
      <integer>993</integer>
      <key>IncomingMailServerUseSSL</key>
      <true/>
      <key>IncomingMailServerUsername</key>
      <string>user@{domain}</string>
      <key>OutgoingMailServerHostName</key>
      <string>{hostname}</string>
      <key>OutgoingMailServerPortNumber</key>
      <integer>465</integer>
      <key>OutgoingMailServerUseSSL</key>
      <true/>
      <key>OutgoingMailServerUsername</key>
      <string>user@{domain}</string>
      <key>PayloadDescription</key>
      <string>Email account configuration for {domain}</string>
      <key>PayloadDisplayName</key>
      <string>{domain} Mail Account</string>
      <key>PayloadIdentifier</key>
      <string>com.{domain_nodot}.mail</string>
      <key>PayloadType</key>
      <string>com.apple.mail.managed</string>
      <key>PayloadUUID</key>
      <string>{uuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>SMIMEEnabled</key>
      <false/>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Mail profile for {domain}</string>
  <key>PayloadDisplayName</key>
  <string>{domain} Mail</string>
  <key>PayloadIdentifier</key>
  <string>com.{domain_nodot}.mailprofile</string>
  <key>PayloadOrganization</key>
  <string>{domain}</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>{profile_uuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
"""


def _read_enabled_protocols() -> dict:
    """Read mailserver.env to determine which protocols are enabled."""
    env = read_mailserver_env(settings.mailserver_env_path)
    return {
        "imap": env.get("ENABLE_IMAP", "1") == "1",
        "pop3": env.get("ENABLE_POP3", "0") == "1",
    }


def _generic_settings(domain: str, hostname: str, email: str = "") -> dict:
    username = email or f"user@{domain}"
    protocols = _read_enabled_protocols()

    result: dict = {
        "domain": domain,
        "hostname": hostname,
        "protocols_enabled": protocols,
        "smtp": {"host": hostname, "port": 465, "security": "SSL/TLS", "username": username},
        "clients": {},
    }

    if protocols["imap"]:
        result["imap"] = {"host": hostname, "port": 993, "security": "SSL/TLS", "username": username}
    if protocols["pop3"]:
        result["pop3"] = {"host": hostname, "port": 995, "security": "SSL/TLS", "username": username}

    incoming_proto = "IMAP" if protocols["imap"] else ("POP3" if protocols["pop3"] else None)
    incoming_port = 993 if protocols["imap"] else 995
    incoming_str = f"Server: {hostname}, Port: {incoming_port}, SSL" if incoming_proto else None

    result["clients"] = {
        "thunderbird": {
            "name": "Mozilla Thunderbird",
            "autoconfig_url": f"https://autoconfig.{domain}/mail/config-v1.1.xml",
            "instructions": "Thunderbird discovers settings automatically when you enter your email address.",
        },
        "outlook": {
            "name": "Microsoft Outlook",
            "protocol": incoming_proto or "IMAP",
            "incoming": incoming_str or f"Server: {hostname}, Port: 993, SSL",
            "outgoing": f"Server: {hostname}, Port: 465, SSL/TLS",
        },
        "android": {
            "name": "Android Mail / Gmail app",
            "protocol": incoming_proto or "IMAP",
            "incoming": incoming_str or f"Server: {hostname}, Port: 993, SSL",
            "outgoing": f"Server: {hostname}, Port: 465, SSL/TLS",
            "note": f"Username: {username}",
        },
        "ios": {
            "name": "Apple Mail (iOS/macOS)",
            "protocol": incoming_proto or "IMAP",
            "incoming": incoming_str or f"Server: {hostname}, Port: 993, SSL",
            "outgoing": f"Server: {hostname}, Port: 465, SSL/TLS",
            "mobileconfig_url": f"/api/mail-profile/{domain}/ios.mobileconfig" + (f"?email={email}" if email else ""),
        },
    }
    return result


@router.get("/{domain}")
def mail_profile(
    domain: str,
    hostname: str = "",
    email: str = "",
    _=Depends(get_current_user),
):
    effective_hostname = hostname or f"mail.{domain}"
    return _generic_settings(domain, effective_hostname, email)


@router.get("/{domain}/autoconfig.xml", response_class=Response)
def thunderbird_autoconfig(
    domain: str,
    hostname: str = "",
    email: str = "",
    _=Depends(get_current_user),
):
    effective_hostname = hostname or f"mail.{domain}"
    protocols = _read_enabled_protocols()
    xml = _THUNDERBIRD_AUTOCONFIG.format(domain=domain, hostname=effective_hostname)
    if not protocols["pop3"]:
        # Remove POP3 section if disabled
        import re
        xml = re.sub(r'\s*<incomingServer type="pop3">.*?</incomingServer>', '', xml, flags=re.DOTALL)
    return Response(content=xml, media_type="application/xml")


@router.get("/{domain}/ios.mobileconfig", response_class=Response)
def ios_mobileconfig(
    domain: str,
    hostname: str = "",
    email: str = "",
    _=Depends(get_current_user),
):
    import uuid
    effective_hostname = hostname or f"mail.{domain}"
    effective_email = email or f"user@{domain}"
    domain_nodot = domain.replace(".", "")
    profile_xml = _IOS_MOBILECONFIG.format(
        domain=domain,
        hostname=effective_hostname,
        domain_nodot=domain_nodot,
        uuid=str(uuid.uuid4()),
        profile_uuid=str(uuid.uuid4()),
    )
    # Replace generic user@domain with actual email if provided
    if email:
        profile_xml = profile_xml.replace(f"user@{domain}", effective_email)
    filename = f"{effective_email}-mail.mobileconfig" if email else f"{domain}-mail.mobileconfig"
    return Response(
        content=profile_xml,
        media_type="application/x-apple-aspen-config",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
