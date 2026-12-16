-- =====================================================================
-- SiliconTrack – hardening: Supabase grants EXECUTE on new public functions
-- to anon/authenticated by default. Internal helpers and trigger functions
-- must not be callable through /rest/v1/rpc (e.g. a user could otherwise
-- create fake notifications via notify_user or forge audit_logs rows).
-- =====================================================================
revoke execute on function
  public.notify_user(uuid, uuid, uuid, text, text, text),
  public.write_audit(text, text, text, jsonb),
  public.notify_overdue_tickets(),
  public.audit_row(),
  public.enforce_email_allowlist(),
  public.handle_new_auth_user(),
  public.sync_allowlist_to_profile(),
  public.revoke_sessions_on_deactivate(),
  public.touch_updated_at(),
  public.tickets_before_insert(),
  public.tickets_after_insert(),
  public.tickets_before_update(),
  public.tickets_after_update(),
  public.comments_after_insert(),
  public.attachments_after_insert()
from public, anon, authenticated;

alter function public.is_terminal_status(public.ticket_status) set search_path = '';
