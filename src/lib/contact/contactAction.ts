import { z } from 'astro/zod';
import { ContactSubmissionError } from './contactService';
import type { ContactSubmissionInput } from './types';

// Contact Form Schema
const contactFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'お名前を入力してください')
    .max(80, 'お名前は80文字以内で入力してください'),
  email: z
    .string()
    .trim()
    .min(1, 'メールアドレスを入力してください')
    .pipe(z.email({ message: '有効なメールアドレスを入力してください' }))
    .pipe(z.string().max(254, 'メールアドレスは254文字以内で入力してください')),
  subject: z
    .string()
    .trim()
    .min(1, '件名を入力してください')
    .max(120, '件名は120文字以内で入力してください'),
  message: z
    .string()
    .trim()
    .min(1, 'メッセージを入力してください')
    .max(4000, 'メッセージは4000文字以内で入力してください'),
});
type ContactForm = z.infer<typeof contactFormSchema>;

type ContactActionFailure = {
  ok: false;
  values: ContactForm;
  fieldErrors: Partial<Record<keyof ContactForm, string[]>>;
  message?: string;
  code?: 'RATE_LIMITED';
};

type ContactActionSuccess = {
  ok: true;
  submissionId: string;
};

export type ContactActionResult = ContactActionFailure | ContactActionSuccess;

type ContactActionDependencies = {
  submitContactSubmission: (input: ContactSubmissionInput) => Promise<{ submissionId: string }>;
};

type ContactActionOptions = {
  remoteIp?: string;
};

const readFormValue = (formData: FormData, key: string): string => {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
};

export const extractContactFormValues = (formData: FormData): ContactForm => ({
  name: readFormValue(formData, 'name'),
  email: readFormValue(formData, 'email'),
  subject: readFormValue(formData, 'subject'),
  message: readFormValue(formData, 'message'),
});

export const createContactActionHandler = ({
  submitContactSubmission,
}: ContactActionDependencies) => {
  return async (
    formData: FormData,
    { remoteIp }: ContactActionOptions = {}
  ): Promise<ContactActionResult> => {
    const values = extractContactFormValues(formData);
    const parsed = contactFormSchema.safeParse(values);

    if (!parsed.success) {
      return {
        ok: false,
        values,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
        message: '入力内容を確認してください。',
      };
    }

    try {
      const result = await submitContactSubmission({
        ...parsed.data,
        turnstileToken: readFormValue(formData, 'cf-turnstile-response'),
        remoteIp,
      });

      return {
        ok: true,
        submissionId: result.submissionId,
      };
    } catch (error) {
      return {
        ok: false,
        values,
        fieldErrors: {},
        code:
          error instanceof ContactSubmissionError && error.code === 'RATE_LIMITED'
            ? 'RATE_LIMITED'
            : undefined,
        message:
          error instanceof ContactSubmissionError
            ? error.message
            : '送信に失敗しました。時間をおいて再度お試しください。',
      };
    }
  };
};
