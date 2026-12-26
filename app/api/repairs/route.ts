import {
  formErrorResponse,
  formResponse,
  readPublicRepairForm,
  sendRepair,
} from "@/lib/inquiries";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { data, photos } = await readPublicRepairForm(request);
    const { status } = await sendRepair(data, photos);
    return formResponse(
      {
        success: true,
        status,
        message:
          status === "activation_pending"
            ? "Delivery to the workshop is unconfirmed. This is not a confirmed booking."
            : "Your request was submitted. This is not a confirmed booking.",
      },
      status === "activation_pending" ? 202 : 200,
    );
  } catch (error) {
    return formErrorResponse(error);
  }
}
