import {
  isBkashCompletedTransaction,
  isBkashUncertainError,
  verifyBkashCompletedPayment,
} from "../src/modules/customer/customer-bkash.gateway"
import { AppError } from "../src/common/utils/app-error"

const expected = { paymentID: "TR0011abc", amount: 450, merchantInvoiceNumber: "FB-65f0c0ffee" }
const completed = {
  paymentID: "TR0011abc",
  trxID: "BFK12345XYZ",
  transactionStatus: "Completed",
  amount: "450.00",
  merchantInvoiceNumber: "FB-65f0c0ffee",
  statusCode: "0000",
}

describe("bKash payment verification", () => {
  it("accepts only a Completed payment with a trxID", () => {
    expect(isBkashCompletedTransaction("Completed", { trxID: "X1" })).toBe(true)
    // a trxID alone is not proof of payment any more
    expect(isBkashCompletedTransaction("Initiated", { trxID: "X1" })).toBe(false)
    expect(isBkashCompletedTransaction("Completed", {})).toBe(false)
  })

  it("passes a matching payment", () => {
    expect(verifyBkashCompletedPayment(completed, expected)).toEqual({ ok: true, trxID: "BFK12345XYZ" })
  })

  it("rejects a different paymentID, amount or invoice", () => {
    expect(verifyBkashCompletedPayment({ ...completed, paymentID: "OTHER" }, expected).ok).toBe(false)
    expect(verifyBkashCompletedPayment({ ...completed, amount: "1.00" }, expected).ok).toBe(false)
    expect(verifyBkashCompletedPayment({ ...completed, amount: undefined }, expected).ok).toBe(false)
    expect(verifyBkashCompletedPayment({ ...completed, merchantInvoiceNumber: "FB-other" }, expected).ok).toBe(false)
    expect(verifyBkashCompletedPayment({ ...completed, statusCode: "2056" }, expected).ok).toBe(false)
    expect(verifyBkashCompletedPayment({ ...completed, transactionStatus: "Failed" }, expected).ok).toBe(false)
  })

  it("tolerates paisa rounding and a missing echoed invoice", () => {
    expect(verifyBkashCompletedPayment({ ...completed, amount: "450.004" }, expected).ok).toBe(true)
    expect(verifyBkashCompletedPayment({ ...completed, merchantInvoiceNumber: undefined }, expected).ok).toBe(true)
  })

  it("marks only transport problems as uncertain", () => {
    expect(isBkashUncertainError(new AppError(502, "BKASH_GATEWAY_UNCERTAIN", "timeout"))).toBe(true)
    expect(isBkashUncertainError(new AppError(502, "BKASH_GATEWAY_ERROR", "declined"))).toBe(false)
  })
})
