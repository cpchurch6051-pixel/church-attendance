export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "허용되지 않은 요청 방식입니다." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "서버에 GEMINI_API_KEY가 설정되지 않았습니다." });
  }

  try {
    const { imageBase64, mimeType, year } = req.body || {};
    if (!imageBase64) {
      return res.status(400).json({ error: "이미지 데이터가 없습니다." });
    }

    const prompt = `
이 이미지는 교회 종이 출석부 표입니다. 연도는 ${year}년입니다.
표의 상단에는 월(예: 10월, 11월, 12월)과 주일 일자(예: 4, 11, 18, 25)가 있고,
왼쪽에는 성도 이름(직분 포함)이 있으며, 칸 안에는 출석 시 빗금(/) 또는 체크(✓, O) 표시가 되어 있습니다.

규칙:
1. 실제로 표에 적어도 한 명 이상 출석 표시(/, ✓, O 등)가 있는 날짜만 추출하세요. (완전히 비어 있는 미래 날짜는 제외)
2. 해당 날짜에 대해 표에 이름이 적힌 모든 성도를 추출하고, 표시가 있으면 "출석", 비어 있으면 "결석"으로 분류하세요.
3. 날짜 형식은 YYYY-MM-DD (예: "${year}-10-04")로 맞추세요.
4. 빈 행이나 제목 행은 제외하세요.

반드시 아래 JSON 배열 형식으로만 응답하세요 (다른 설명 금지):
[
  { "name": "석수환 장로", "date": "${year}-10-04", "status": "출석" },
  { "name": "황문흠 성도", "date": "${year}-10-04", "status": "결석" }
]
`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType || "image/jpeg",
                    data: imageBase64
                  }
                }
              ]
            }
          ],
          generationConfig: { response_mime_type: "application/json" }
        })
      }
    );

    const data = await geminiRes.json();
    if (!geminiRes.ok) {
      return res.status(geminiRes.status).json({
        error: data.error?.message || "Gemini API 호출 실패"
      });
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    const parsed = JSON.parse(rawText);
    return res.status(200).json({ results: parsed });
  } catch (err) {
    return res.status(500).json({ error: err.message || "서버 분석 오류" });
  }
}
