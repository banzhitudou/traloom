import { describe, expect, it } from 'vitest'
import { describeVisionTest, parseVisionOcr, VISION_OCR_PROMPT } from '../src/shared/vision-ocr'

describe('vision OCR transcription', () => {
  it('reports a pass only when the complete test text matches', () => {
    expect(describeVisionTest({ ok: true, text: 'Traloom 2468' }).status).toBe('success')
    expect(describeVisionTest({ ok: true, text: 'Ｔｒａｌｏｏｍ\n２４６８' }).status).toBe('success')
    for (const text of ['2468', 'Traloom 2469', '', 'Traloom 2468 extra']) {
      expect(describeVisionTest({ ok: true, text }).status).toBe('warning')
    }
  })
  it('distinguishes cancellation from a failed request', () => {
    expect(describeVisionTest({ ok: false, error: '已取消，未发送图片。' }).status).toBe('cancelled')
    expect(describeVisionTest({ ok: false, error: 'HTTP 401' }).status).toBe('error')
    expect(describeVisionTest({ ok: false }).title).toBe('测试失败')
  })
  it('preserves numbers, units and Japanese text', () => {
    expect(parseVisionOcr('{"text":"消費電力 2.36 kW\\n-0.37kW"}')).toBe('消費電力 2.36 kW\n-0.37kW')
    expect(parseVisionOcr('```json\n{"text":"原文"}\n```')).toBe('原文')
  })
  it('rejects empty, malformed and truncated results', () => {
    for (const text of ['', 'plain text', '{"text":""}', '{"text":12}', '{"text":"abc']) expect(() => parseVisionOcr(text)).toThrow()
  })
  it('requests faithful transcription rather than translation', () => {
    expect(VISION_OCR_PROMPT).toContain('绝不翻译')
    expect(VISION_OCR_PROMPT).toContain('不要猜测')
  })
})
