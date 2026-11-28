import type { BiasRating } from "~/enums/biasRatingKey";

export const LAST_UPDATED = new Date("2025-10-21");

export const SCALE: {
  key: BiasRating;
  label: string;
  description: string;
}[] = [
  {
    key: "left",
    label: "Leva",
    description:
      "Izrazito leva usmeritev. Pogosto podpira progresivne ali liberalne ideje oz. stranke.",
  },
  {
    key: "center-left",
    label: "Center leva",
    description:
      "Blago leva naklonjenost. Poročanje je večinoma uravnoteženo, z rahlo liberalno perspektivo.",
  },
  {
    key: "center",
    label: "Center",
    description:
      "Nevtralen ali uravnotežen pristop, ki se trudi za objektivnost in se izogiba politični pristranskosti.",
  },
  {
    key: "center-right",
    label: "Center desna",
    description:
      "Blago desna naklonjenost. Poročanje je večinoma uravnoteženo, z rahlo konservativno perspektivo.",
  },
  {
    key: "right",
    label: "Desna",
    description:
      "Izrazito desna usmeritev. Pogosto podpira konservativne ali tradicionalne ideje oz. stranke.",
  },
];

export const STUDIES = [
  {
    title: "Analiza pristranskosti v slovenskih medijih",
    authors: "Caporusso et al.",
    year: 2024,
    href: "https://www.eecs.qmul.ac.uk/~mpurver/papers/caporusso-et-al24jadt-politics.pdf",
    summary:
      "Računska raziskava, ki korpus novic poveže z anketami o medijski potrošnji in politični usmeritvi bralcev ter zgradi klasifikator politične usmeritve medijskih hiš.",
  },
  {
    title: "Medijski pluralizem in ideološka usmeritev",
    authors: "Besednjak Valič et al.",
    year: 2023,
    href: "https://www.frontiersin.org/journals/communication/articles/10.3389/fcomm.2023.1143786/full",
    summary:
      "Analiza 1.434 besedil iz 10 slovenskih medijev z Janis-Fadnerjevim koeficientom. Kot glavno značilnost slovenskega medijskega prostora ugotavlja šibko pluralnost.",
  },
];

export const METHODOLOGY_FAQS = [
  {
    question: "Kako Vidik ocenjuje medijsko pristranskost?",
    answer:
      "Kjer je mogoče, uporabimo ocene iz znanstvenih raziskav (Caporusso et al. 2024; Besednjak Valič et al. 2023), analize vsebine in lastništva. Za medije, ki jih raziskave ne pokrivajo ali se ne ujemajo z našo lestvico, ocene določimo sami.",
  },
  {
    question: "Kakšna je lestvica pristranskosti na Vidiku?",
    answer:
      "Vidik uporablja petstopenjsko lestvico: Leva, Center leva, Center, Center desna in Desna. Ocene opisujejo politično usmeritev medijske hiše, ne posameznih člankov.",
  },
  {
    question: "Kaj pomeni ocena Center?",
    answer:
      "Mediji z oceno Center imajo nevtralen ali uravnotežen pristop in se trudijo za objektivnost ter izogibanje političnim pristranskostim.",
  },
  {
    question: "Ali so ocene pristranskosti znanstveno utemeljene?",
    answer:
      "Delno. Raziskave pokrivajo le del slovenskih medijev in se ne preslikajo vedno neposredno na našo lestvico. Preostale ocene so naša lastna ocena na podlagi vsebine, lastništva in splošnega poročanja.",
  },
];
