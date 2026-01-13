import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, ActivityIndicator, TextInput, ScrollView } from "react-native";
import { useAuth } from "../../contexts/AuthContext";

const API_BASE_URL = "http://localhost:5001/api";

type Message = {
  sender: string;
  senderRole: 'customer' | 'mechanic';
  message: string;
  createdAt: string;
  isRead: boolean;
};

type ServiceRequest = {
  _id: string;
  customer: any;
  vehicle: any;
  description: string;
  status: string;
  conversation: Message[];
};

export default function ApptScreen() {
  const { user, token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [sendingMessage, setSendingMessage] = useState<string | null>(null);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [messageInputs, setMessageInputs] = useState<{ [key: string]: string }>({});
  const [expandedRequest, setExpandedRequest] = useState<string | null>(null);

  useEffect(() => {
    if (user) fetchRequests();
  }, [user]);

  async function fetchRequests() {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/service-request/mechanic/${user?._id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      const acceptedRequests = data.filter((req: ServiceRequest) => req.status === 'accepted' || req.status === 'question');
      setRequests(acceptedRequests);
    } catch {
      Alert.alert("Error", "Failed to fetch service requests.");
    } finally {
      setLoading(false);
    }
  }

  async function sendMessage(requestId: string) {
    const message = messageInputs[requestId]?.trim();
    if (!message) {
      Alert.alert("Error", "Please enter a message");
      return;
    }

    setSendingMessage(requestId);
    try {
      const res = await fetch(`${API_BASE_URL}/service-request/${requestId}/message`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message }),
      });

      if (res.ok) {
        // Clear input
        setMessageInputs(prev => ({ ...prev, [requestId]: '' }));
        // Refresh requests
        await fetchRequests();
        // Mark messages as read
        await markAsRead(requestId);
      } else {
        const error = await res.json();
        Alert.alert("Error", error.error || "Failed to send message");
      }
    } catch (err) {
      Alert.alert("Error", "Failed to send message");
      console.error(err);
    } finally {
      setSendingMessage(null);
    }
  }

  async function markAsRead(requestId: string) {
    try {
      await fetch(`${API_BASE_URL}/service-request/${requestId}/read`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (err) {
      console.error("Failed to mark as read:", err);
    }
  }

  function formatTimestamp(date: string) {
    const d = new Date(date);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString();
  }

  function toggleExpanded(requestId: string) {
    if (expandedRequest === requestId) {
      setExpandedRequest(null);
    } else {
      setExpandedRequest(requestId);
      markAsRead(requestId);
    }
  }

  function renderMessage(msg: Message, index: number) {
    const isMechanic = msg.senderRole === 'mechanic';
    
    return (
      <View 
        key={index} 
        style={[
          styles.messageBubble,
          isMechanic ? styles.mechanicBubble : styles.customerBubble
        ]}
      >
        <View style={styles.messageHeader}>
          <Text style={styles.senderLabel}>
            {isMechanic ? '🔧 You' : '👤 Customer'}
          </Text>
          <Text style={styles.timestamp}>{formatTimestamp(msg.createdAt)}</Text>
        </View>
        <Text style={styles.messageText}>{msg.message}</Text>
        {!msg.isRead && !isMechanic && (
          <Text style={styles.unreadDot}>●</Text>
        )}
      </View>
    );
  }

  function renderRequest({ item }: { item: ServiceRequest }) {
    const isExpanded = expandedRequest === item._id;
    const unreadCount = item.conversation?.filter(msg => 
      msg.senderRole === 'customer' && !msg.isRead
    ).length || 0;

    return (
      <View style={styles.requestContainer}>
        <TouchableOpacity onPress={() => toggleExpanded(item._id)}>
          <View style={styles.requestHeader}>
            <View style={styles.requestHeaderLeft}>
              <Text style={styles.customerName}>{item.customer?.username || 'Customer'}</Text>
              <Text style={styles.vehicleInfo}>
                {item.vehicle?.make} {item.vehicle?.model} {item.vehicle?.year}
              </Text>
            </View>
            <View style={styles.requestHeaderRight}>
              {unreadCount > 0 && (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
                </View>
              )}
              <Text style={styles.expandIcon}>{isExpanded ? '▼' : '▶'}</Text>
            </View>
          </View>
        </TouchableOpacity>

        {isExpanded && (
          <View style={styles.expandedContent}>
            <View style={styles.requestDetails}>
              <Text style={styles.detailLabel}>Issue:</Text>
              <Text style={styles.detailText}>{item.description}</Text>
              <Text style={styles.detailLabel}>Status:</Text>
              <Text style={[styles.statusBadge, item.status === 'accepted' ? styles.status_accepted : styles.status_question]}>
                {item.status.toUpperCase()}
              </Text>
            </View>

            <View style={styles.conversationSection}>
              <Text style={styles.conversationTitle}>
                💬 Conversation ({item.conversation?.length || 0})
              </Text>
              
              <ScrollView style={styles.messagesContainer}>
                {item.conversation && item.conversation.length > 0 ? (
                  item.conversation.map((msg, idx) => renderMessage(msg, idx))
                ) : (
                  <Text style={styles.noMessages}>No messages yet. Start the conversation!</Text>
                )}
              </ScrollView>

              <View style={styles.messageInputContainer}>
                <TextInput
                  style={styles.messageInput}
                  value={messageInputs[item._id] || ''}
                  onChangeText={text => setMessageInputs(prev => ({ ...prev, [item._id]: text }))}
                  placeholder="Type your message..."
                  multiline
                  maxLength={1000}
                />
                <TouchableOpacity
                  style={[styles.sendButton, sendingMessage === item._id && styles.sendButtonDisabled]}
                  onPress={() => sendMessage(item._id)}
                  disabled={sendingMessage === item._id}
                >
                  {sendingMessage === item._id ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.sendButtonText}>Send</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerContainer}>
        <Text style={styles.title}>Accepted Appointments</Text>
        <TouchableOpacity onPress={fetchRequests} style={styles.refreshButton}>
          <Text style={styles.refreshButtonText}>🔄 Refresh</Text>
        </TouchableOpacity>
      </View>
      
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007BFF" />
          <Text style={styles.loadingText}>Loading appointments...</Text>
        </View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={item => item._id}
          renderItem={renderRequest}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No active appointments found.</Text>
            </View>
          }
          contentContainerStyle={styles.listContent}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  headerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: '#333',
  },
  refreshButton: {
    padding: 10,
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
  },
  refreshButtonText: {
    fontSize: 14,
    color: '#007BFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
  listContent: {
    padding: 15,
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
  },
  requestContainer: {
    backgroundColor: '#fff',
    marginBottom: 15,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'hidden',
  },
  requestHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  requestHeaderLeft: {
    flex: 1,
  },
  requestHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  customerName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  vehicleInfo: {
    fontSize: 14,
    color: '#666',
  },
  unreadBadge: {
    backgroundColor: '#FF3B30',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  unreadBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  expandIcon: {
    fontSize: 16,
    color: '#007BFF',
  },
  expandedContent: {
    padding: 15,
  },
  requestDetails: {
    marginBottom: 15,
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    marginTop: 8,
    marginBottom: 4,
  },
  detailText: {
    fontSize: 14,
    color: '#333',
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    alignSelf: 'flex-start',
    overflow: 'hidden',
  },
  status_accepted: {
    backgroundColor: '#34C759',
    color: '#fff',
  },
  status_question: {
    backgroundColor: '#FF9500',
    color: '#fff',
  },
  conversationSection: {
    marginTop: 10,
  },
  conversationTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  messagesContainer: {
    maxHeight: 300,
    marginBottom: 15,
  },
  noMessages: {
    textAlign: 'center',
    color: '#999',
    fontStyle: 'italic',
    padding: 20,
  },
  messageBubble: {
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    maxWidth: '85%',
  },
  mechanicBubble: {
    backgroundColor: '#007BFF',
    alignSelf: 'flex-end',
  },
  customerBubble: {
    backgroundColor: '#E9ECEF',
    alignSelf: 'flex-start',
  },
  messageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  senderLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  timestamp: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.8)',
  },
  messageText: {
    fontSize: 14,
    color: '#fff',
    lineHeight: 20,
  },
  unreadDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    color: '#FF3B30',
    fontSize: 20,
  },
  messageInputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    paddingTop: 10,
  },
  messageInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 14,
    maxHeight: 100,
    backgroundColor: '#fff',
  },
  sendButton: {
    backgroundColor: '#007BFF',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    minWidth: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#ccc',
  },
  sendButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
});
