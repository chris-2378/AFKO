import { CONTACT_SUBJECTS } from "./constants";

export type ContactPayload = {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
};

export type ContactErrors = Partial<Record<keyof ContactPayload, string>>;

/** Validation rules shared by the form (client) and the server action. */
export function checkContact(data: ContactPayload): ContactErrors {
  const errors: ContactErrors = {};
  if (data.name.trim().length < 2) errors.name = "Please enter your full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim()))
    errors.email = "Please enter a valid email address, like name@example.com.";
  if (data.phone.trim() && !/^\+?[\d\s()-]{7,20}$/.test(data.phone.trim()))
    errors.phone = "Please enter a valid phone number, or leave it empty.";
  if (!(CONTACT_SUBJECTS as readonly string[]).includes(data.subject)) errors.subject = "Please choose a subject.";
  if (data.message.trim().length < 10) errors.message = "Please write a little more (at least 10 characters).";
  else if (data.message.length > 4000) errors.message = "Please keep your message under 4,000 characters.";
  return errors;
}
