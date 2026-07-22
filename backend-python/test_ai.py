import ollama

print("Testing the AI Brain...")

# This sends a simple "Hello" to your local AI model
response = ollama.chat(model='llama3.2', messages=[
  {'role': 'user', 'content': 'Hello! Can you hear me?'},
])

print("\n--- AI RESPONSE ---")
print(response['message']['content'])