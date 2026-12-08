import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal/legal-page";
import { SITE } from "@/lib/constants";
import { getLang } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Terms of service · AFKO",
  description: "The rules for using AFKO: reporting cases, SMS and USSD, and the organisation portal.",
  alternates: { canonical: "/terms" },
};

const UPDATED = { en: "Last updated: 7 December 2026", fr: "Dernière mise à jour : 7 décembre 2026" };
const mail = <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>;

const EN: LegalSection[] = [
  {
    id: "about",
    title: "About these terms",
    body: (
      <p>
        These terms apply to the AFKO website, the report form, AFKO SMS and USSD services and the organisation portal (together, &quot;AFKO&quot;). By
        using AFKO you accept them. If you do not agree, please do not use AFKO. Our <a href="/privacy">privacy policy</a> explains how we handle
        information.
      </p>
    ),
  },
  {
    id: "not-emergency",
    title: "AFKO is not an emergency service",
    body: (
      <>
        <p>
          <strong>
            In danger, follow the instructions of local authorities and call emergency services: Police 117, Fire brigade 118.
          </strong>
        </p>
        <p>
          AFKO helps partner organisations check what is happening on Mount Cameroon. It does not predict earthquakes or eruptions. Events, confidence
          scores and maps may be incomplete, delayed or wrong, for example when sensors are offline or few people report. Official public alerts are issued
          only by an authorised organisation; information on AFKO is not a guarantee that an area is safe.
        </p>
      </>
    ),
  },
  {
    id: "reporting",
    title: "Reporting cases",
    body: (
      <>
        <p>Anyone may report what they felt, heard or saw. When you report, you agree to:</p>
        <ul>
          <li>report honestly and only what you experienced;</li>
          <li>not send false, joke or automated reports, or the same report many times;</li>
          <li>not include other people&apos;s personal information, insults or threats in notes.</li>
        </ul>
        <p>
          False reports can delay help for real events. AFKO filters suspicious reports automatically and may ignore or remove any report. You allow AFKO
          and its partner organisations to use your reports, in anonymous form, for monitoring, alerts, research and public information.
        </p>
      </>
    ),
  },
  {
    id: "sms",
    title: "SMS and USSD",
    body: (
      <p>
        AFKO SMS and USSD services may be charged at your mobile operator&apos;s normal rates. Alert messages are sent only to numbers that subscribed; send
        STOP to unsubscribe. Delivery depends on mobile networks and is not guaranteed.
      </p>
    ),
  },
  {
    id: "members",
    title: "Organisation portal",
    body: (
      <>
        <p>The portal is only for people invited by AFKO or their organisation&apos;s admin. Members agree to:</p>
        <ul>
          <li>keep their password and Google account secure and not share access;</li>
          <li>act only within the role their organisation gave them;</li>
          <li>approve alerts and publish findings carefully and in line with their organisation&apos;s procedures;</li>
          <li>treat non-public data, such as exact report locations, as confidential and use it only for monitoring and response.</li>
        </ul>
        <p>
          Actions in the portal are recorded. AFKO may suspend an account or an organisation that misuses the platform. Signing in with Google is optional
          and only works for accounts that were already invited.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <p>
        Do not try to break, overload or get around the security of AFKO, access data you are not allowed to see, collect data from AFKO automatically
        without permission, or use AFKO to spread false alerts or rumours.
      </p>
    ),
  },
  {
    id: "content",
    title: "Content and data",
    body: (
      <p>
        Public news, rumour checks and findings are published by the named partner organisation, which is responsible for them. AFKO&apos;s software and
        design belong to the AFKO project team. Map data is © OpenStreetMap contributors and used under its licence.
      </p>
    ),
  },
  {
    id: "availability",
    title: "Availability",
    body: (
      <p>
        AFKO is provided &quot;as is&quot;. We work to keep it running, including offline features for low network areas, but it may be unavailable at
        times, for example during maintenance or network and power outages. We may change or stop features at any time.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Limitation of liability",
    body: (
      <p>
        To the extent the law allows, the AFKO project team and its partner organisations are not liable for any loss or damage caused by relying on
        information shown on AFKO, by delays or errors in reports, scores or alerts, or by AFKO being unavailable. Nothing in these terms limits liability
        that cannot be limited by law.
      </p>
    ),
  },
  {
    id: "law",
    title: "Governing law",
    body: <p>These terms are governed by the laws of the Republic of Cameroon.</p>,
  },
  {
    id: "changes",
    title: "Changes and contact",
    body: (
      <p>
        We may update these terms and will show the new date at the top of this page. Continuing to use AFKO after a change means you accept it. Questions:{" "}
        {mail}.
      </p>
    ),
  },
];

const FR: LegalSection[] = [
  {
    id: "about",
    title: "À propos de ces conditions",
    body: (
      <p>
        Ces conditions s&apos;appliquent au site AFKO, au formulaire de signalement, aux services SMS et USSD d&apos;AFKO et au portail des organisations
        (ensemble, « AFKO »). En utilisant AFKO, vous les acceptez. Si vous n&apos;êtes pas d&apos;accord, n&apos;utilisez pas AFKO. Notre{" "}
        <a href="/privacy">politique de confidentialité</a> explique comment nous traitons les informations.
      </p>
    ),
  },
  {
    id: "not-emergency",
    title: "AFKO n’est pas un service d’urgence",
    body: (
      <>
        <p>
          <strong>En cas de danger, suivez les consignes des autorités locales et appelez les secours : Police 117, Sapeurs-pompiers 118.</strong>
        </p>
        <p>
          AFKO aide les organisations partenaires à vérifier ce qui se passe sur le mont Cameroun. AFKO ne prédit ni les séismes ni les éruptions. Les
          événements, scores de confiance et cartes peuvent être incomplets, en retard ou faux, par exemple quand des capteurs sont hors service ou que peu de
          personnes signalent. Les alertes publiques officielles sont émises uniquement par une organisation autorisée ; les informations d&apos;AFKO ne
          garantissent pas qu&apos;une zone est sûre.
        </p>
      </>
    ),
  },
  {
    id: "reporting",
    title: "Signaler un cas",
    body: (
      <>
        <p>Tout le monde peut signaler ce qu&apos;il a ressenti, entendu ou vu. En signalant, vous acceptez de :</p>
        <ul>
          <li>signaler honnêtement et uniquement ce que vous avez vécu ;</li>
          <li>ne pas envoyer de signalements faux, pour rire, automatiques ou répétés ;</li>
          <li>ne pas inclure dans les notes d&apos;informations personnelles sur autrui, d&apos;insultes ni de menaces.</li>
        </ul>
        <p>
          Les faux signalements peuvent retarder les secours. AFKO filtre automatiquement les signalements suspects et peut ignorer ou retirer tout
          signalement. Vous autorisez AFKO et ses partenaires à utiliser vos signalements, sous forme anonyme, pour la surveillance, les alertes, la
          recherche et l&apos;information du public.
        </p>
      </>
    ),
  },
  {
    id: "sms",
    title: "SMS et USSD",
    body: (
      <p>
        Les services SMS et USSD d&apos;AFKO peuvent être facturés au tarif normal de votre opérateur. Les alertes ne sont envoyées qu&apos;aux numéros
        abonnés ; envoyez STOP pour vous désabonner. La réception dépend des réseaux mobiles et n&apos;est pas garantie.
      </p>
    ),
  },
  {
    id: "members",
    title: "Portail des organisations",
    body: (
      <>
        <p>Le portail est réservé aux personnes invitées par AFKO ou par l&apos;administrateur de leur organisation. Les membres s&apos;engagent à :</p>
        <ul>
          <li>protéger leur mot de passe et leur compte Google et ne pas partager leur accès ;</li>
          <li>agir uniquement dans le rôle donné par leur organisation ;</li>
          <li>approuver les alertes et publier leurs conclusions avec soin, selon les procédures de leur organisation ;</li>
          <li>traiter les données non publiques, comme les positions exactes, comme confidentielles, pour la surveillance et l&apos;intervention seulement.</li>
        </ul>
        <p>
          Les actions dans le portail sont enregistrées. AFKO peut suspendre un compte ou une organisation qui abuse de la plateforme. La connexion avec
          Google est facultative et ne fonctionne que pour les comptes déjà invités.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Usage acceptable",
    body: (
      <p>
        N&apos;essayez pas de casser, de surcharger ou de contourner la sécurité d&apos;AFKO, d&apos;accéder à des données qui ne vous sont pas destinées, de
        collecter automatiquement des données sans autorisation, ni d&apos;utiliser AFKO pour diffuser de fausses alertes ou des rumeurs.
      </p>
    ),
  },
  {
    id: "content",
    title: "Contenus et données",
    body: (
      <p>
        Les actualités, vérifications de rumeurs et conclusions publiques sont publiées par l&apos;organisation partenaire nommée, qui en est responsable. Le
        logiciel et le design d&apos;AFKO appartiennent à l&apos;équipe du projet AFKO. Les données cartographiques sont © les contributeurs
        d&apos;OpenStreetMap, utilisées selon leur licence.
      </p>
    ),
  },
  {
    id: "availability",
    title: "Disponibilité",
    body: (
      <p>
        AFKO est fourni « tel quel ». Nous faisons en sorte qu&apos;il fonctionne, y compris hors ligne dans les zones à faible réseau, mais il peut être
        indisponible par moments, par exemple lors d&apos;une maintenance ou de coupures de réseau ou d&apos;électricité. Nous pouvons modifier ou arrêter
        des fonctions à tout moment.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Limitation de responsabilité",
    body: (
      <p>
        Dans la mesure permise par la loi, l&apos;équipe du projet AFKO et ses partenaires ne sont pas responsables des pertes ou dommages causés par
        l&apos;utilisation des informations d&apos;AFKO, par des retards ou erreurs dans les signalements, scores ou alertes, ou par l&apos;indisponibilité
        d&apos;AFKO. Rien dans ces conditions ne limite une responsabilité que la loi interdit de limiter.
      </p>
    ),
  },
  {
    id: "law",
    title: "Droit applicable",
    body: <p>Ces conditions sont régies par les lois de la République du Cameroun.</p>,
  },
  {
    id: "changes",
    title: "Modifications et contact",
    body: (
      <p>
        Nous pouvons mettre à jour ces conditions et indiquerons la nouvelle date en haut de cette page. Continuer à utiliser AFKO après un changement vaut
        acceptation. Questions : {mail}.
      </p>
    ),
  },
];

export default async function TermsPage() {
  const lang = await getLang();
  const fr = lang === "fr";
  return (
    <LegalPage
      title={fr ? "Conditions d’utilisation" : "Terms of service"}
      intro={fr ? "Les règles d’utilisation d’AFKO : signalements, SMS et USSD, et portail des organisations." : "The rules for using AFKO: reporting cases, SMS and USSD, and the organisation portal."}
      updatedLabel={UPDATED[lang]}
      contentsLabel={fr ? "Sommaire" : "Contents"}
      sections={fr ? FR : EN}
      other={{ href: "/privacy", label: fr ? "Politique de confidentialité →" : "Privacy policy →" }}
    />
  );
}
