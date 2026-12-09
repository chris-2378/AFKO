import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal/legal-page";
import { SITE } from "@/lib/constants";
import { getLang } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Privacy policy · AFKO",
  description: "What AFKO collects when you report a case, use SMS or USSD, or sign in as a member, and how it is used and protected.",
  alternates: { canonical: "/privacy" },
};

const UPDATED = { en: "Last updated: 7 December 2026", fr: "Dernière mise à jour : 7 décembre 2026" };
const mail = <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>;

const EN: LegalSection[] = [
  {
    id: "who",
    title: "Who we are",
    body: (
      <>
        <p>
          AFKO is a monitoring platform for Mount Cameroon (Fako). It combines readings from seismic stations and seismoscopes with reports from people
          living around the mountain, so that partner organisations can check events and warn communities faster. AFKO is run by the AFKO project team in
          Buea, South West Region, Cameroon, with partner organisations such as MINAT, the Regional Delegation of Scientific Research and Innovation (South West), IRGM and the University of Buea.
        </p>
        <p>This policy explains what we collect, why, who can see it and the choices you have. Contact us at {mail} with any question.</p>
      </>
    ),
  },
  {
    id: "reports",
    title: "When you report a case",
    body: (
      <>
        <p>You can report shaking, sounds or volcanic signs without an account. A report contains:</p>
        <ul>
          <li>what you felt, heard or saw, the time, and an optional short note;</li>
          <li>
            a location: your phone&apos;s GPS position only if you allow it, a point you place on the map, or a neighbourhood you choose;
          </li>
          <li>
            a random device identifier created by the app on your phone. We store only a salted hash of it, never the identifier itself, so we can spot
            duplicate and prank reports without knowing who you are.
          </li>
        </ul>
        <p>We do not ask for your name, phone number or email to report a case.</p>
      </>
    ),
  },
  {
    id: "sms",
    title: "SMS and USSD",
    body: (
      <>
        <p>
          If you report by SMS or USSD, or subscribe to SMS alerts, we process your phone number through our SMS provider, Africa&apos;s Talking. We keep a
          salted hash of the number to recognise repeat messages, and, for alert subscribers only, an encrypted copy so alerts can be sent to you. Members of
          partner organisations only ever see a masked number (for example +237 6•• ••• •12).
        </p>
        <p>Send STOP to leave SMS alerts at any time.</p>
      </>
    ),
  },
  {
    id: "members",
    title: "Members of partner organisations",
    body: (
      <>
        <p>
          The organisation portal is only for people invited by an AFKO administrator or their organisation&apos;s admin. There is no public sign-up. For
          members we keep their name, work email, organisation and roles, and a record of sign-ins and important actions (such as approving an alert) in an
          audit log.
        </p>
      </>
    ),
  },
  {
    id: "google",
    title: "Sign in with Google",
    body: (
      <>
        <p>Members may sign in with their Google account instead of a password. When they do, Google shares with AFKO:</p>
        <ul>
          <li>their name and email address, and whether Google has verified the email;</li>
          <li>their profile picture and Google account identifier.</li>
        </ul>
        <p>
          We use this information only to confirm that the person is an existing, invited member and to sign them in to the portal. If the Google account
          does not belong to an invited member, it is refused and the account record created for that attempt is deleted.
        </p>
        <p>
          We do not use Google user data for advertising, we do not sell it, and we do not share it with anyone except the service providers listed below
          that host the platform. We do not request access to Gmail, Google Drive, contacts or any other Google data. AFKO&apos;s use of information received
          from Google APIs adheres to the{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer" target="_blank">
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>
      </>
    ),
  },
  {
    id: "use",
    title: "How we use information",
    body: (
      <ul>
        <li>to detect, locate and check seismic and volcanic events, and to estimate how strongly they were felt;</li>
        <li>to filter out duplicate, automated or prank reports;</li>
        <li>to let authorised organisations review events, issue alerts and answer rumours;</li>
        <li>to send SMS alerts to people who subscribed;</li>
        <li>to keep the platform secure and to keep a record of who approved what.</li>
      </ul>
    ),
  },
  {
    id: "public",
    title: "What is made public",
    body: (
      <p>
        Public pages show events and reports only at neighbourhood level: an event&apos;s area is rounded to about 1 km, and reports are shown by
        neighbourhood with their type and intensity. Exact report locations, notes, device hashes and phone numbers are never published.
      </p>
    ),
  },
  {
    id: "sharing",
    title: "Who we share it with",
    body: (
      <>
        <p>Inside AFKO, members of partner organisations see the data their role allows. Outside AFKO, we use these service providers:</p>
        <ul>
          <li>Supabase: database and member sign-in;</li>
          <li>Vercel: hosting of the website;</li>
          <li>Africa&apos;s Talking: sending and receiving SMS and USSD;</li>
          <li>Google: sign-in for members who choose it;</li>
          <li>our email provider: sending sign-in emails and messages from the contact form.</li>
        </ul>
        <p>We do not sell personal information and we do not use advertising or analytics trackers.</p>
      </>
    ),
  },
  {
    id: "device",
    title: "Cookies and storage on your device",
    body: (
      <ul>
        <li>a language cookie that remembers English or French;</li>
        <li>sign-in cookies for members of the portal;</li>
        <li>storage on your phone that keeps reports waiting while you are offline, the random device identifier, and maps saved for offline use.</li>
      </ul>
    ),
  },
  {
    id: "retention",
    title: "How long we keep it",
    body: (
      <p>
        Reports and sensor readings are kept as a scientific and safety record of each event, including after the event ends. Member accounts are kept
        while the person is a member; when an admin removes them, their account is deleted and only their name remains on past actions in the audit log.
        Live positions of field teams expire after 10 minutes. SMS subscriptions last until you send STOP.
      </p>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <p>
        Data is sent over encrypted connections (HTTPS). Access inside the database is limited by role, phone numbers are hashed or encrypted, and every
        sign-in and alert decision is recorded. No system is perfectly secure; if we learn of a breach that affects you, we will tell you and the partner
        organisations concerned.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your choices and rights",
    body: (
      <p>
        You can ask us what information we hold about you, ask us to correct it, or ask us to delete it, by writing to {mail}. Because public reports are
        anonymous, we may need the report time and neighbourhood to find yours. Members can also ask their organisation&apos;s admin. Google sign-in can be
        disconnected at any time from your Google account settings under &quot;Third-party apps and services&quot;.
      </p>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: <p>The organisation portal is for adults working for partner organisations. Anyone may report a case, and we never ask for age or identity.</p>,
  },
  {
    id: "changes",
    title: "Changes and contact",
    body: (
      <p>
        We will update this page if our practices change and show the new date at the top. Questions or requests: {mail}, Buea, Fako Division, South West
        Region, Cameroon.
      </p>
    ),
  },
];

const FR: LegalSection[] = [
  {
    id: "who",
    title: "Qui nous sommes",
    body: (
      <>
        <p>
          AFKO est une plateforme de surveillance du mont Cameroun (Fako). Elle combine les relevés des stations sismiques et des sismoscopes avec les
          signalements des habitants, afin que les organisations partenaires vérifient les événements et préviennent la population plus vite. AFKO est
          gérée par l&apos;équipe du projet AFKO à Buea, région du Sud-Ouest, Cameroun, avec des partenaires tels que le MINAT, la Délégation régionale de la Recherche scientifique et de l&apos;Innovation (Sud-Ouest),
          l&apos;IRGM et l&apos;Université de Buea.
        </p>
        <p>Cette politique explique ce que nous collectons, pourquoi, qui peut le voir et vos choix. Pour toute question : {mail}.</p>
      </>
    ),
  },
  {
    id: "reports",
    title: "Quand vous signalez un cas",
    body: (
      <>
        <p>Vous pouvez signaler une secousse, des bruits ou des signes volcaniques sans compte. Un signalement contient :</p>
        <ul>
          <li>ce que vous avez ressenti, entendu ou vu, l&apos;heure et une courte note facultative ;</li>
          <li>un lieu : la position GPS de votre téléphone seulement si vous l&apos;autorisez, un point placé sur la carte, ou un quartier choisi ;</li>
          <li>
            un identifiant aléatoire créé par l&apos;application sur votre téléphone. Nous n&apos;en gardons qu&apos;une empreinte salée, jamais
            l&apos;identifiant lui-même, pour repérer les doublons et les canulars sans savoir qui vous êtes.
          </li>
        </ul>
        <p>Nous ne demandons ni votre nom, ni votre numéro, ni votre e-mail pour signaler un cas.</p>
      </>
    ),
  },
  {
    id: "sms",
    title: "SMS et USSD",
    body: (
      <>
        <p>
          Si vous signalez par SMS ou USSD, ou vous abonnez aux alertes SMS, votre numéro passe par notre prestataire SMS, Africa&apos;s Talking. Nous gardons
          une empreinte salée du numéro pour reconnaître les messages répétés et, pour les abonnés uniquement, une copie chiffrée pour vous envoyer les
          alertes. Les membres des organisations partenaires ne voient qu&apos;un numéro masqué (par exemple +237 6•• ••• •12).
        </p>
        <p>Envoyez STOP pour quitter les alertes SMS à tout moment.</p>
      </>
    ),
  },
  {
    id: "members",
    title: "Membres des organisations partenaires",
    body: (
      <p>
        Le portail est réservé aux personnes invitées par un administrateur AFKO ou par l&apos;administrateur de leur organisation. Il n&apos;y a pas
        d&apos;inscription publique. Pour les membres, nous gardons leur nom, leur e-mail professionnel, leur organisation et leurs rôles, ainsi qu&apos;un
        journal des connexions et des actions importantes (comme l&apos;approbation d&apos;une alerte).
      </p>
    ),
  },
  {
    id: "google",
    title: "Connexion avec Google",
    body: (
      <>
        <p>Les membres peuvent se connecter avec leur compte Google au lieu d&apos;un mot de passe. Google transmet alors à AFKO :</p>
        <ul>
          <li>leur nom et leur adresse e-mail, et si Google a vérifié cette adresse ;</li>
          <li>leur photo de profil et l&apos;identifiant de leur compte Google.</li>
        </ul>
        <p>
          Nous utilisons ces informations uniquement pour vérifier que la personne est un membre invité et pour la connecter au portail. Si le compte Google
          n&apos;appartient pas à un membre invité, il est refusé et le compte créé pour cette tentative est supprimé.
        </p>
        <p>
          Nous n&apos;utilisons pas les données Google à des fins publicitaires, nous ne les vendons pas et ne les partageons qu&apos;avec les prestataires
          d&apos;hébergement listés plus bas. Nous ne demandons accès ni à Gmail, ni à Google Drive, ni aux contacts. L&apos;utilisation par AFKO des
          informations reçues des API Google respecte la{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer" target="_blank">
            Google API Services User Data Policy
          </a>
          , y compris les exigences d&apos;utilisation limitée (Limited Use).
        </p>
      </>
    ),
  },
  {
    id: "use",
    title: "Utilisation des informations",
    body: (
      <ul>
        <li>détecter, localiser et vérifier les événements sismiques et volcaniques, et estimer leur intensité ressentie ;</li>
        <li>écarter les signalements en double, automatiques ou malveillants ;</li>
        <li>permettre aux organisations autorisées d&apos;examiner les événements, d&apos;émettre des alertes et de répondre aux rumeurs ;</li>
        <li>envoyer des alertes SMS aux abonnés ;</li>
        <li>sécuriser la plateforme et garder la trace de qui a approuvé quoi.</li>
      </ul>
    ),
  },
  {
    id: "public",
    title: "Ce qui est rendu public",
    body: (
      <p>
        Les pages publiques montrent les événements et les signalements au niveau du quartier : la zone d&apos;un événement est arrondie à environ 1 km, et
        les signalements sont affichés par quartier avec leur type et leur intensité. Les positions exactes, les notes, les empreintes d&apos;appareil et les
        numéros de téléphone ne sont jamais publiés.
      </p>
    ),
  },
  {
    id: "sharing",
    title: "Avec qui nous partageons",
    body: (
      <>
        <p>Au sein d&apos;AFKO, les membres voient les données que leur rôle permet. Hors d&apos;AFKO, nous utilisons ces prestataires :</p>
        <ul>
          <li>Supabase : base de données et connexion des membres ;</li>
          <li>Vercel : hébergement du site ;</li>
          <li>Africa&apos;s Talking : envoi et réception des SMS et USSD ;</li>
          <li>Google : connexion des membres qui le choisissent ;</li>
          <li>notre service d&apos;e-mail : e-mails de connexion et messages du formulaire de contact.</li>
        </ul>
        <p>Nous ne vendons aucune donnée personnelle et n&apos;utilisons aucun traceur publicitaire ou de mesure d&apos;audience.</p>
      </>
    ),
  },
  {
    id: "device",
    title: "Cookies et stockage sur votre appareil",
    body: (
      <ul>
        <li>un cookie de langue qui retient l&apos;anglais ou le français ;</li>
        <li>des cookies de connexion pour les membres du portail ;</li>
        <li>un stockage sur votre téléphone pour les signalements en attente hors ligne, l&apos;identifiant aléatoire et les cartes enregistrées.</li>
      </ul>
    ),
  },
  {
    id: "retention",
    title: "Durée de conservation",
    body: (
      <p>
        Les signalements et les relevés sont conservés comme archive scientifique et de sécurité de chaque événement, y compris après celui-ci. Les comptes
        des membres sont gardés tant que la personne est membre ; lorsqu&apos;un administrateur la retire, son compte est supprimé et seul son nom reste sur
        ses actions passées dans le journal. Les positions en direct des équipes de terrain expirent après 10 minutes. Un abonnement SMS dure jusqu&apos;à
        l&apos;envoi de STOP.
      </p>
    ),
  },
  {
    id: "security",
    title: "Sécurité",
    body: (
      <p>
        Les données circulent sur des connexions chiffrées (HTTPS). L&apos;accès dans la base est limité selon le rôle, les numéros sont hachés ou chiffrés,
        et chaque connexion et décision d&apos;alerte est enregistrée. Aucun système n&apos;est parfaitement sûr ; si une fuite vous concerne, nous vous en
        informerons, ainsi que les organisations partenaires concernées.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Vos choix et vos droits",
    body: (
      <p>
        Vous pouvez nous demander quelles informations nous détenons sur vous, les faire corriger ou les faire supprimer en écrivant à {mail}. Comme les
        signalements publics sont anonymes, nous aurons peut-être besoin de l&apos;heure et du quartier pour retrouver le vôtre. Les membres peuvent aussi
        s&apos;adresser à l&apos;administrateur de leur organisation. La connexion Google peut être retirée à tout moment dans les paramètres de votre compte
        Google, rubrique « Applications et services tiers ».
      </p>
    ),
  },
  {
    id: "children",
    title: "Enfants",
    body: (
      <p>
        Le portail est destiné aux adultes travaillant pour les organisations partenaires. Tout le monde peut signaler un cas, et nous ne demandons jamais
        l&apos;âge ni l&apos;identité.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Modifications et contact",
    body: (
      <p>
        Nous mettrons cette page à jour si nos pratiques changent, avec la nouvelle date en haut. Questions ou demandes : {mail}, Buea, département du
        Fako, région du Sud-Ouest, Cameroun.
      </p>
    ),
  },
];

export default async function PrivacyPage() {
  const lang = await getLang();
  const fr = lang === "fr";
  return (
    <LegalPage
      title={fr ? "Politique de confidentialité" : "Privacy policy"}
      intro={
        fr
          ? "Ce que nous collectons quand vous signalez un cas, utilisez les SMS ou vous connectez comme membre, et comment nous le protégeons."
          : "What we collect when you report a case, use SMS or sign in as a member, and how we protect it."
      }
      updatedLabel={UPDATED[lang]}
      contentsLabel={fr ? "Sommaire" : "Contents"}
      sections={fr ? FR : EN}
      other={{ href: "/terms", label: fr ? "Conditions d’utilisation →" : "Terms of service →" }}
    />
  );
}
