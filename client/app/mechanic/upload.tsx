import React, { useState, useEffect } from "react";
import { createClient } from '@supabase/supabase-js';
import { useAuth } from '../../contexts/AuthContext';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';

// Initialize Supabase
const supabaseUrl = 'https://jurvyppjndbokswyapqt.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1cnZ5cHBqbmRib2tzd3lhcHF0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjMxMjg1MzIsImV4cCI6MjA3ODcwNDUzMn0.-BDKj50cmdsnfqkU4lKtJoTfUhy6PfrqZf0_XaR0QnU';
const supabase = createClient(supabaseUrl, supabaseKey);

const API_BASE_URL = "http://localhost:5001/api";

// Zod schema for certification form validation
const certificationFormSchema = z.object({
  certifications: z.array(z.object({
    documents: z.array(z.string()).optional(),
    name: z.string().min(1, "Certification name is required"),
    issuingBody: z.string().min(1, "Issuing body is required"),
    issueDate: z.string().min(1, "Issue date is required"),
    expiryDate: z.string().optional(),
    certificateNumber: z.string().optional(),
  })).optional(),
});

type CertificationFormValues = z.infer<typeof certificationFormSchema>;
export default function UploadCertificate() {
  const router = useRouter();
  const { user, token } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CertificationFormValues>({
    resolver: zodResolver(certificationFormSchema),
    defaultValues: {
      certifications: [{ documents: [], name: '', issuingBody: '', issueDate: '', expiryDate: '', certificateNumber: '' }],
    },
  });

  const certifications = watch('certifications');

  // Fetch existing certifications on mount
  useEffect(() => {
    const fetchCertifications = async () => {
      if (!user?._id || !token) return;
      
      try {
        const response = await fetch(`${API_BASE_URL}/list/mechanics/${user._id}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        
        if (response.ok) {
          const data = await response.json();
          if (data.certifications && data.certifications.length > 0) {
            setValue('certifications', data.certifications);
          }
        }
      } catch (error) {
        console.error('Error fetching certifications:', error);
      }
    };

    fetchCertifications();
  }, [user?._id, token, setValue]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>, certIndex: number) => {
    if (event.target.files && event.target.files[0]) {
      const selectedFile = event.target.files[0];
      const allowedTypes = ['image/png', 'image/jpeg', 'application/pdf'];

      if (!allowedTypes.includes(selectedFile.type)) {
        Alert.alert('Error', 'Invalid file type. Please upload a PNG, JPEG, or PDF file.');
        return;
      }

      handleFileUpload(selectedFile, certIndex);
    }
  };

  const onSubmit = async (data: CertificationFormValues) => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/list/mechanics/${user?._id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });
      
      if (res.ok) {
        Alert.alert('Success', 'Certifications updated successfully!');
        router.back();
      } else {
        const errorData = await res.json();
        Alert.alert('Error', errorData.error || 'Failed to update certifications');
      }
    } catch (error) {
      console.error('Error updating certifications:', error);
      Alert.alert('Error', 'Failed to update certifications');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileUpload = async (file: File, certIndex: number) => {
    setUploadingIndex(certIndex);
    try {
      const filePath = `certificates/${Date.now()}_${file.name}`;

      // Upload file to Supabase
      const { data, error } = await supabase.storage
        .from('certificates')
        .upload(filePath, file);

      if (error) {
        console.error('Error uploading file:', error.message);
        Alert.alert('Error', `Failed to upload file: ${error.message}`);
        setUploadingIndex(null);
        return;
      }

      console.log('File uploaded successfully:', data);
      const publicUrl = data ? supabase.storage.from('certificates').getPublicUrl(data.path).data?.publicUrl : null;
      
      if (publicUrl) {
        // Update the specific certification's documents array in the form
        const currentCerts = certifications || [];
        if (currentCerts[certIndex]) {
          const updatedCerts = [...currentCerts];
          updatedCerts[certIndex] = {
            ...updatedCerts[certIndex],
            documents: [...(updatedCerts[certIndex].documents || []), publicUrl],
          };
          setValue('certifications', updatedCerts);
          Alert.alert('Success', 'Document uploaded successfully!');
        }
      }
    } catch (err) {
      console.error('Unexpected error:', err);
      Alert.alert('Error', 'An unexpected error occurred during upload');
    } finally {
      setUploadingIndex(null);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Upload Certifications</Text>
      </View>

      <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Certifications</Text>
                  <Controller
                    control={control}
                    name="certifications"
                    render={({ field: { onChange, value } }) => (
                      <View>
                        {value?.map((cert: any, index: number) => (
                          <View key={index} style={styles.certificationGroup}>
                            <Text style={styles.certificationTitle}>Certification {index + 1}</Text>
                            
                            {/* Document Upload Section */}
                            <View style={styles.uploadSection}>
                              <Text style={styles.label}>Upload Documents</Text>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,application/pdf"
                                onChange={(e) => handleFileChange(e, index)}
                                style={{ marginBottom: 10 }}
                              />
                              {uploadingIndex === index && <Text style={styles.uploadingText}>Uploading...</Text>}
                              {cert.documents && cert.documents.length > 0 && (
                                <View style={styles.documentsContainer}>
                                  <Text style={styles.documentsLabel}>Uploaded Documents:</Text>
                                  {cert.documents.map((doc: string, docIndex: number) => (
                                    <Text key={docIndex} style={styles.documentLink}>{doc.substring(0, 50) + '...'}</Text>
                                  ))}
                                </View>
                              )}
                            </View>

                            <Text style={styles.label}>Certification Name *</Text>
                            <TextInput
                              style={styles.input}
                              value={cert.name || ''}
                              onChangeText={(text) => {
                                const updatedCerts = [...value];
                                updatedCerts[index].name = text;
                                onChange(updatedCerts);
                              }}
                              placeholder="Enter certification name"
                            />
                            
                            <Text style={styles.label}>Issuing Body *</Text>
                            <TextInput
                              style={styles.input}
                              value={cert.issuingBody || ''}
                              onChangeText={(text) => {
                                const updatedCerts = [...value];
                                updatedCerts[index].issuingBody = text;
                                onChange(updatedCerts);
                              }}
                              placeholder="Enter issuing body"
                            />
                            
                            <Text style={styles.label}>Issue Date *</Text>
                            <TextInput
                              style={styles.input}
                              value={cert.issueDate || ''}
                              onChangeText={(text) => {
                                const updatedCerts = [...value];
                                updatedCerts[index].issueDate = text;
                                onChange(updatedCerts);
                              }}
                              placeholder="YYYY-MM-DD"
                            />
                            
                            <Text style={styles.label}>Expiry Date</Text>
                            <TextInput
                              style={styles.input}
                              value={cert.expiryDate || ''}
                              onChangeText={(text) => {
                                const updatedCerts = [...value];
                                updatedCerts[index].expiryDate = text;
                                onChange(updatedCerts);
                              }}
                              placeholder="YYYY-MM-DD"
                            />
                            
                            <Text style={styles.label}>Certificate Number</Text>
                            <TextInput
                              style={styles.input}
                              value={cert.certificateNumber || ''}
                              onChangeText={(text) => {
                                const updatedCerts = [...value];
                                updatedCerts[index].certificateNumber = text;
                                onChange(updatedCerts);
                              }}
                              placeholder="Enter certificate number"
                            />
                            
                            {value.length > 1 && (
                              <TouchableOpacity
                                style={styles.removeButton}
                                onPress={() => {
                                  const updatedCerts = value.filter((_: any, i: number) => i !== index);
                                  onChange(updatedCerts);
                                }}
                              >
                                <Text style={styles.removeButtonText}>Remove Certification</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        ))}
                        
                        <TouchableOpacity
                          style={styles.addButton}
                          onPress={() => {
                            const newCert = { documents: [], name: '', issuingBody: '', issueDate: '', expiryDate: '', certificateNumber: '' };
                            const updatedCerts = value ? [...value, newCert] : [newCert];
                            onChange(updatedCerts);
                          }}
                        >
                          <Text style={styles.addButtonText}>+ Add Another Certification</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  />
                  {errors.certifications && (
                    <Text style={styles.errorText}>{errors.certifications.message}</Text>
                  )}
                </View>

                <TouchableOpacity
                  style={[styles.submitButton, isLoading && styles.submitButtonDisabled]}
                  onPress={handleSubmit(onSubmit)}
                  disabled={isLoading}
                >
                  <Text style={styles.submitButtonText}>
                    {isLoading ? 'Saving...' : 'Save Certifications'}
                  </Text>
                </TouchableOpacity>
            </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#fff',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  backButton: {
    marginBottom: 10,
  },
  backButtonText: {
    color: '#007AFF',
    fontSize: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
  },
  section: {
    backgroundColor: '#fff',
    margin: 16,
    padding: 16,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 16,
  },
  certificationGroup: {
    backgroundColor: '#f9f9f9',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  certificationTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  uploadSection: {
    marginBottom: 16,
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  uploadingText: {
    color: '#007AFF',
    fontSize: 14,
    marginTop: 8,
  },
  documentsContainer: {
    marginTop: 12,
    padding: 8,
    backgroundColor: '#f0f8ff',
    borderRadius: 4,
  },
  documentsLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 6,
  },
  documentLink: {
    fontSize: 12,
    color: '#007AFF',
    marginBottom: 4,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555',
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 6,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
    marginBottom: 4,
  },
  removeButton: {
    backgroundColor: '#ff3b30',
    padding: 12,
    borderRadius: 6,
    marginTop: 16,
    alignItems: 'center',
  },
  removeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  addButton: {
    backgroundColor: '#007AFF',
    padding: 14,
    borderRadius: 6,
    alignItems: 'center',
    marginTop: 12,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  errorText: {
    color: '#ff3b30',
    fontSize: 14,
    marginTop: 8,
  },
  submitButton: {
    backgroundColor: '#34C759',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    margin: 16,
    marginTop: 24,
  },
  submitButtonDisabled: {
    backgroundColor: '#a0a0a0',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
});