export interface GraphProfile {
  name: string;
  email: string;
  jobTitle: string | null;
  department: string | null;
  oid: string;
  photo: string | null;
}

function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

/** Получение профиля и фото пользователя через Microsoft Graph API. */
export async function fetchGraphProfile(accessToken: string): Promise<GraphProfile> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const me = await fetch('https://graph.microsoft.com/v1.0/me', { headers }).then((r) => {
    if (!r.ok) throw new Error('Не удалось получить профиль Microsoft Graph');
    return r.json();
  });

  let photo: string | null = null;
  try {
    const resp = await fetch('https://graph.microsoft.com/v1.0/me/photo/$value', { headers });
    if (resp.ok) photo = await blobToDataURL(await resp.blob());
  } catch {
    /* фото может отсутствовать — не критично */
  }

  return {
    name: me.displayName || '',
    email: me.mail || me.userPrincipalName || '',
    jobTitle: me.jobTitle || null,
    department: me.department || null,
    oid: me.id,
    photo,
  };
}
