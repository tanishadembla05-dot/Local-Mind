import os

print("--- DIAGNOSTICS ---")
print("1. Python is currently 'standing' in this folder:")
print(os.getcwd())

print("\n2. Python sees these files in this folder:")
print(os.listdir('.'))

target = r"E:\LocalMInd - Backend\test.pdf"
print(f"\n3. Does the file exist at the exact path '{target}'?")
print(os.path.exists(target))