import React from 'react';
export function ChildSafety(){
  return <main className="min-h-screen bg-sheet p-5">
    <article className="bg-paper border border-rule rounded-2xl max-w-2xl mx-auto p-6 space-y-4">
      <h1 className="font-serif text-3xl font-bold">PocketAlbum Child Safety Standards</h1>
      <p>PocketAlbum is operated by Ramona LLC and intended for adults aged 18 and older. We prohibit child sexual abuse and exploitation (CSAE) and child sexual abuse material (CSAM), including solicitation or grooming of minors, exploitation, and any content or conduct that sexually abuses or endangers children.</p>
      <h2 className="font-semibold text-lg">Report a concern</h2>
      <p>Use the report control on messages, images, profiles, groups or collection content. Select Child safety concern when applicable. Do not download, copy, upload, or share suspected abusive material to make a report. You can also contact our designated safety contact directly at <a className="underline text-pine" href="mailto:devinjjenkins90@gmail.com">devinjjenkins90@gmail.com</a>.</p>
      <h2 className="font-semibold text-lg">Enforcement</h2>
      <p>Ramona LLC prioritizes child safety reports for prompt review, restricts access to prohibited content and accounts, and takes action under the community rules. Confirmed illegal material must be handled and reported to the relevant competent authority in accordance with applicable law. We may retain only information required for such obligations.</p>
      <p>If someone is in immediate danger, contact local emergency services.</p>
      <a className="block underline text-pine" href="/community-rules">Community rules</a>
      <a className="block underline text-pine" href="/privacy">Privacy notice</a>
      <a className="block underline text-pine" href="/">Back to PocketAlbum</a>
    </article>
  </main>;
}
