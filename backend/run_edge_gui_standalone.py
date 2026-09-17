import sys
import json

input_file = sys.argv[1]
output_file = sys.argv[2]

with open(input_file, 'r', encoding='utf-8') as f:
    config = json.load(f)

job_url = config.get("jobUrl", "")
resume_data = config.get("resumeData", {})
mode = config.get("mode", "hybrid")
api_key = config.get("apiKey", "")
resume_pdf_base64 = config.get("resumePdfBase64", "")

print("==============================================================")
print("LAUNCHING A REAL MICROSOFT EDGE WINDOW ON YOUR DESKTOP...")
print(f"Target URL: {job_url}")
print("==============================================================")

sys.path.append('backend')
from automation_engine import submit_application_headless

result = submit_application_headless(api_key, resume_data, job_url, mode=mode, headed=True, resume_pdf_base64=resume_pdf_base64)

with open(output_file, 'w', encoding='utf-8') as f:
    json.dump(result, f, indent=2)

print("Finished! Result written successfully.")
